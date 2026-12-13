import { getPrisma, Prisma } from "@bismillah/db";
import {
  PRODUCT_COLOR_OPTION,
  divisionForDistrict,
  normalizeBdPhone,
  normalizeCouponCode,
  normalizeProductColor,
} from "@bismillah/shared";
import { forget } from "./remember";
import { quoteCheckoutCoupon } from "./quote-coupon";
import { epsReady, startEpsCheckout } from "./eps";
import { sslcommerzReady, startSslcommerzCheckout } from "./sslcommerz";

const SHIPPING = {
  inside: 8_000n,
  outside: 13_000n,
} as const;

export type PlaceOrderInput = {
  idempotencyKey: string;
  contact: string;
  firstName: string;
  lastName: string;
  phone: string;
  address: string;
  city: string;
  postal: string;
  shipping: string;
  items: Array<{ slug: string; color: string; qty: number }>;
  customerNote?: string;
  landingPage?: string;
  /** Honeypot. Real customers leave this empty. */
  company?: string;
  /** When the form was opened, ms since epoch. */
  startedAt?: number;
  payment?: "cod" | "sslcommerz" | "eps";
  couponCode?: string;
};

export type PlaceOrderResult =
  | { ok: true; number: string; payUrl?: string; totalPaisa: string; discountPaisa: string }
  | { ok: false; error: string };

class OrderReject extends Error {}

function clean(value: string, max: number) {
  return value.trim().slice(0, max);
}

function looksFake(name: string, address: string) {
  const folded = `${name} ${address}`.toLowerCase();
  if (name.length < 2) return true;
  if (/^(.)\1{4,}$/i.test(name.replace(/\s/g, ""))) return true;
  if (/\b(test|fake|asdf|qwerty|spam)\b/.test(folded)) return true;
  if (address.length < 6) return true;
  return false;
}

async function reviewOrder(
  prisma: ReturnType<typeof getPrisma>,
  input: { phone: string; name: string; address: string },
): Promise<{ ok: true; tags: string[] } | { ok: false; error: string }> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = await prisma.order.findMany({
    where: {
      customerPhone: input.phone,
      placedAt: { gte: since },
      status: { not: "cancelled" },
    },
    orderBy: { placedAt: "desc" },
    take: 8,
    select: { status: true, placedAt: true, customerSnapshot: true },
  });

  if (recent.length >= 4) {
    return {
      ok: false,
      error: "Too many orders from this number today. Call the shop if you still need a piece.",
    };
  }

  const duplicate = recent.find((order) => {
    if (order.status !== "pending" && order.status !== "confirmed") return false;
    if (Date.now() - order.placedAt.getTime() > 3 * 60 * 60 * 1000) return false;
    const snap = order.customerSnapshot;
    if (!snap || typeof snap !== "object" || Array.isArray(snap)) return false;
    const prior = (snap as { address?: string }).address ?? "";
    return prior.trim().toLowerCase() === input.address.trim().toLowerCase();
  });
  if (duplicate) {
    return {
      ok: false,
      error: "We already have this order. We'll call this number to confirm.",
    };
  }

  const tags = ["website"];
  if (recent.length >= 2 || looksFake(input.name, input.address)) tags.push("needs-review");
  return { ok: true, tags };
}

function emailFrom(contact: string): string | null {
  const value = contact.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
  return value;
}

export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const key = input.idempotencyKey.trim();
  if (!/^[0-9a-f-]{16,80}$/i.test(key)) {
    return { ok: false, error: "Could not start this order. Refresh and try again." };
  }

  const phone = normalizeBdPhone(input.phone) ?? normalizeBdPhone(input.contact);
  const lastName = clean(input.lastName, 80);
  const firstName = clean(input.firstName, 80);
  const address = clean(input.address, 240);
  const city = clean(input.city, 80);
  const postal = clean(input.postal, 20);
  const shipping = input.shipping === "outside" ? "outside" : input.shipping === "inside" ? "inside" : "";
  const customerNote = clean(input.customerNote ?? "", 240);
  const landingPage =
    typeof input.landingPage === "string" && /^\/l\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.landingPage)
      ? input.landingPage
      : "";

  if (!phone) return { ok: false, error: "Enter a valid Bangladesh mobile number." };
  if (!lastName || !address || !city || !shipping) {
    return { ok: false, error: "Fill in name, address, city, and phone." };
  }
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 20) {
    return { ok: false, error: "Your cart is empty." };
  }

  const merged = new Map<string, { slug: string; color: string; qty: number }>();
  for (const item of input.items) {
    const slug = clean(String(item?.slug ?? ""), 80);
    const color = clean(String(item?.color ?? ""), 40) || "Black";
    const qty = Math.floor(Number(item?.qty));
    if (!slug || !Number.isFinite(qty) || qty < 1) continue;
    const id = `${slug}::${color}`;
    const prev = merged.get(id);
    merged.set(id, { slug, color, qty: Math.min(5, (prev?.qty ?? 0) + qty) });
  }
  const lines = [...merged.values()];
  if (lines.length === 0) return { ok: false, error: "Your cart is empty." };

  const name = [firstName, lastName].filter(Boolean).join(" ");
  const email = emailFrom(input.contact);
  const deliveryFee = SHIPPING[shipping];
  const payMethod =
    input.payment === "eps" ? "eps" : input.payment === "sslcommerz" ? "sslcommerz" : "cod";
  const payOnline = payMethod !== "cod";
  if (payMethod === "eps" && !(await epsReady())) {
    return { ok: false, error: "Online pay is not set up yet. Choose cash on delivery." };
  }
  if (payMethod === "sslcommerz" && !sslcommerzReady()) {
    return { ok: false, error: "Online pay is not set up yet. Choose cash on delivery." };
  }

  try {
    const prisma = getPrisma();
    const existing = await prisma.order.findUnique({
      where: { idempotencyKey: key },
      select: { number: true, paymentStatus: true, total: true, discountTotal: true },
    });
    if (existing) {
      const totals = {
        totalPaisa: existing.total.toString(),
        discountPaisa: existing.discountTotal.toString(),
      };
      if (existing.paymentStatus === "paid") return { ok: true, number: existing.number, ...totals };
      if (payOnline || existing.paymentStatus === "pending" || existing.paymentStatus === "failed") {
        const pay =
          payMethod === "eps"
            ? await startEpsCheckout(existing.number)
            : await startSslcommerzCheckout(existing.number);
        if (!pay.ok) return pay;
        return { ...pay, ...totals };
      }
      return { ok: true, number: existing.number, ...totals };
    }

    const guard = await reviewOrder(prisma, { phone, name, address });
    if (!guard.ok) return guard;

    const products = await prisma.product.findMany({
      where: { slug: { in: lines.map((line) => line.slug) }, deletedAt: null, status: "published" },
      select: {
        id: true,
        name: true,
        slug: true,
        variants: {
          where: { isActive: true },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            sku: true,
            price: true,
            salePrice: true,
            stockOnHand: true,
            stockReserved: true,
            optionValues: {
              select: {
                optionValue: { select: { value: true, option: { select: { name: true } } } },
              },
            },
          },
        },
        media: {
          where: { type: "image" },
          orderBy: { sortOrder: "asc" },
          select: { storageKey: true, variantId: true },
        },
      },
    });
    const bySlug = new Map(products.map((product) => [product.slug, product]));

    const priced = lines.map((line) => {
      const product = bySlug.get(line.slug);
      const wanted = normalizeProductColor(line.color) ?? line.color;
      const colored = product?.variants.find((item) => {
        const hit = item.optionValues.find(
          (row) => row.optionValue.option.name === PRODUCT_COLOR_OPTION,
        );
        if (!hit) return false;
        const name = normalizeProductColor(hit.optionValue.value) ?? hit.optionValue.value;
        return name === wanted;
      });
      const variant = colored ?? product?.variants[0];
      if (!product || !variant) {
        throw new OrderReject("A product in your cart is no longer available.");
      }
      const free = variant.stockOnHand - variant.stockReserved;
      if (free < line.qty) {
        throw new OrderReject(
          `${product.name}${colored ? ` (${wanted})` : ""} does not have enough stock.`,
        );
      }
      const unit = variant.salePrice != null && variant.salePrice > 0n ? variant.salePrice : variant.price;
      const imageKey =
        product.media.find((shot) => shot.variantId === variant.id)?.storageKey ??
        product.media[0]?.storageKey ??
        null;
      return {
        ...line,
        color: wanted,
        productId: product.id,
        name: product.name,
        variantId: variant.id,
        sku: variant.sku,
        imageKey,
        unit,
        lineTotal: unit * BigInt(line.qty),
      };
    });

    const subtotal = priced.reduce((sum, line) => sum + line.lineTotal, 0n);
    const couponCode = normalizeCouponCode(input.couponCode ?? "");
    let couponId: string | null = null;
    let discountTotal = 0n;
    if (couponCode) {
      const quoted = await quoteCheckoutCoupon({
        code: couponCode,
        items: priced.map((line) => ({ slug: line.slug, qty: line.qty })),
        phone,
      });
      if (!quoted.ok) return quoted;
      couponId = quoted.couponId;
      discountTotal = BigInt(quoted.discountPaisa);
    }
    const total = subtotal - discountTotal + deliveryFee;
    if (payOnline && total < 1_000n) {
      return { ok: false, error: "Online pay starts at ৳10. Choose cash on delivery for this order." };
    }

    const number = await prisma.$transaction(
      async (tx) => {
        const again = await tx.order.findUnique({
          where: { idempotencyKey: key },
          select: { number: true },
        });
        if (again) return again.number;

        for (const line of priced) {
          const reserved = await tx.$executeRaw`
            UPDATE product_variants
            SET stock_reserved = stock_reserved + ${line.qty},
                version = version + 1,
                updated_at = NOW()
            WHERE id::text = ${line.variantId}
              AND is_active = true
              AND stock_on_hand - stock_reserved >= ${line.qty}
          `;
          if (reserved !== 1) throw new OrderReject(`${line.name} does not have enough stock.`);
          await tx.product.update({
            where: { id: line.productId },
            data: { soldCount: { increment: line.qty } },
          });
        }

        const customer = await tx.customer.upsert({
          where: { phone },
          create: {
            name,
            phone,
            email,
            orderCount: 1,
            totalSpent: total,
          },
          update: {
            name,
            ...(email ? { email } : {}),
            orderCount: { increment: 1 },
            totalSpent: { increment: total },
          },
        });
        if (customer.isBlocked) throw new OrderReject("This number cannot place an order. Call the shop.");

        if (couponId) {
          const coupon = await tx.coupon.findUnique({
            where: { id: couponId },
            select: { isActive: true, usageLimit: true, perCustomerLimit: true },
          });
          if (!coupon?.isActive) throw new OrderReject("This coupon is not valid.");
          if (coupon.usageLimit != null) {
            const used = await tx.couponRedemption.count({ where: { couponId } });
            if (used >= coupon.usageLimit) throw new OrderReject("This coupon has already been fully used.");
          }
          if (coupon.perCustomerLimit != null && coupon.perCustomerLimit > 0) {
            const used = await tx.couponRedemption.count({
              where: { couponId, customerId: customer.id },
            });
            if (used >= coupon.perCustomerLimit) throw new OrderReject("You have already used this coupon.");
          }
        }

        await tx.address.create({
          data: {
            customerId: customer.id,
            division: divisionForDistrict(city),
            district: city,
            addressLine: postal ? `${address}, ${postal}` : address,
          },
        });

        const numbered = await tx.$queryRaw<Array<{ next_order_number: string }>>`
          SELECT next_order_number() AS next_order_number
        `;
        const orderNumber = numbered[0]?.next_order_number;
        if (!orderNumber) throw new OrderReject("Could not assign an order number.");

        const snapshot: Prisma.InputJsonValue = {
          name,
          phone,
          email,
          address,
          city,
          postal,
          shipping,
        };

        const order = await tx.order.create({
          data: {
            number: orderNumber,
            customerId: customer.id,
            customerPhone: phone,
            customerSnapshot: snapshot,
            channel: "website",
            source: "direct",
            status: "pending",
            paymentStatus: payOnline ? "pending" : "unpaid",
            fulfillmentStatus: "unfulfilled",
            subtotal,
            discountTotal,
            deliveryFee,
            total,
            ...(couponId ? { couponId } : {}),
            customerNote: customerNote || null,
            landingPage: landingPage || null,
            tags: guard.tags,
            idempotencyKey: key,
            items: {
              create: priced.map((line) => ({
                variantId: line.variantId,
                name: line.name,
                sku: line.sku,
                variantLabel: line.color,
                imageKey: line.imageKey,
                unitPrice: line.unit,
                qty: line.qty,
                lineTotal: line.lineTotal,
              })),
            },
            ...(payOnline
              ? {}
              : {
                  payments: {
                    create: {
                      provider: "cod",
                      method: "cod" as const,
                      amount: total,
                      status: "unpaid" as const,
                    },
                  },
                }),
            history: {
              create: {
                field: "status",
                toValue: "pending",
                note: landingPage ? `Placed from ${landingPage}` : "Placed on the website",
              },
            },
            reservations: {
              create: priced.map((line) => ({
                variantId: line.variantId,
                qty: line.qty,
                expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
              })),
            },
            ...(couponId
              ? {
                  redemption: {
                    create: {
                      couponId,
                      customerId: customer.id,
                      discount: discountTotal,
                    },
                  },
                }
              : {}),
          },
          select: { number: true },
        });
        return order.number;
      },
      { timeout: 20_000 },
    );

    forget("published-products");
    const totals = { totalPaisa: total.toString(), discountPaisa: discountTotal.toString() };
    if (payOnline) {
      const pay = payMethod === "eps" ? await startEpsCheckout(number) : await startSslcommerzCheckout(number);
      if (!pay.ok) return pay;
      return { ...pay, ...totals };
    }
    return { ok: true, number, ...totals };
  } catch (error) {
    if (error instanceof OrderReject) return { ok: false, error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const row = await getPrisma().order.findUnique({
        where: { idempotencyKey: key },
        select: { number: true, total: true, discountTotal: true },
      });
      if (row) {
        const totals = { totalPaisa: row.total.toString(), discountPaisa: row.discountTotal.toString() };
        if (payOnline) {
          const pay = payMethod === "eps" ? await startEpsCheckout(row.number) : await startSslcommerzCheckout(row.number);
          if (!pay.ok) return pay;
          return { ...pay, ...totals };
        }
        return { ok: true, number: row.number, ...totals };
      }
    }
    console.error("[web] place order failed:", error);
    return { ok: false, error: "Could not place the order. Try again in a moment." };
  }
}
