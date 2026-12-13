import {
  PRODUCT_COLOR_OPTION,
  PRODUCT_COLORS,
  normalizeProductColor,
  parseColorStocks,
  type ProductColorStock,
} from "@bismillah/shared";
import { uniqueSku } from "./catalog-write";
import { getPrisma } from "@bismillah/db";

type Db = ReturnType<typeof getPrisma>;
type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];

const variantColorSelect = {
  id: true,
  sku: true,
  isActive: true,
  stockReserved: true,
  optionValues: {
    select: {
      optionValueId: true,
      optionValue: {
        select: { value: true, option: { select: { name: true } } },
      },
    },
  },
} as const;

export function colorFromVariant(variant: {
  optionValues: Array<{ optionValue: { value: string; option: { name: string } } }>;
}) {
  const hit = variant.optionValues.find(
    (row) => row.optionValue.option.name === PRODUCT_COLOR_OPTION,
  );
  return hit ? normalizeProductColor(hit.optionValue.value) : null;
}

export function parseProductColorBody(raw: unknown) {
  return parseColorStocks(raw);
}

export async function syncProductColorVariants(
  db: Tx | Db,
  input: {
    productId: string;
    colors: ProductColorStock[];
    price: bigint;
    salePrice?: bigint | null;
    baseSku: string;
  },
) {
  const colors = input.colors;
  if (colors.length === 0) {
    throw new Error("Pick at least one colour.");
  }

  let option = await db.productOption.findFirst({
    where: { productId: input.productId, name: PRODUCT_COLOR_OPTION },
    select: { id: true },
  });
  if (!option) {
    option = await db.productOption.create({
      data: { productId: input.productId, name: PRODUCT_COLOR_OPTION, sortOrder: 0 },
      select: { id: true },
    });
  }

  const valueIds = new Map<string, string>();
  for (const [index, color] of PRODUCT_COLORS.entries()) {
    const existing = await db.productOptionValue.findFirst({
      where: { optionId: option.id, value: color.name },
      select: { id: true },
    });
    if (existing) {
      valueIds.set(color.name, existing.id);
      await db.productOptionValue.update({
        where: { id: existing.id },
        data: { sortOrder: index },
      });
      continue;
    }
    if (!colors.some((row) => row.name === color.name)) continue;
    const created = await db.productOptionValue.create({
      data: { optionId: option.id, value: color.name, sortOrder: index },
      select: { id: true },
    });
    valueIds.set(color.name, created.id);
  }

  let variants = await db.productVariant.findMany({
    where: { productId: input.productId },
    orderBy: { createdAt: "asc" },
    select: variantColorSelect,
  });

  const used = new Set<string>();

  for (const color of colors) {
    const valueId = valueIds.get(color.name);
    if (!valueId) continue;

    let variant = variants.find((row) => colorFromVariant(row) === color.name && !used.has(row.id));
    if (!variant) {
      variant = variants.find((row) => colorFromVariant(row) == null && !used.has(row.id));
      if (variant) {
        try {
          await db.variantOptionValue.create({
            data: { variantId: variant.id, optionValueId: valueId },
          });
        } catch {
          // Already linked from an earlier save.
        }
        variant = {
          ...variant,
          optionValues: [
            ...variant.optionValues,
            {
              optionValueId: valueId,
              optionValue: { value: color.name, option: { name: PRODUCT_COLOR_OPTION } },
            },
          ],
        };
      }
    }

    const priceData = {
      price: input.price,
      ...(input.salePrice !== undefined ? { salePrice: input.salePrice } : {}),
      stockOnHand: color.stock,
      isActive: true,
    };

    if (!variant) {
      const suffix =
        PRODUCT_COLORS.find((item) => item.name === color.name)?.skuSuffix ?? "CLR";
      const sku = await uniqueSku(db, `${input.baseSku}-${suffix}`);
      await db.productVariant.create({
        data: {
          productId: input.productId,
          sku,
          ...priceData,
          optionValues: { create: [{ optionValueId: valueId }] },
        },
      });
    } else {
      used.add(variant.id);
      await db.productVariant.update({
        where: { id: variant.id },
        data: priceData,
      });
    }
  }

  variants = await db.productVariant.findMany({
    where: { productId: input.productId },
    orderBy: { createdAt: "asc" },
    select: variantColorSelect,
  });

  const selected = new Set(colors.map((row) => row.name));
  const keep = variants.filter((row) => {
    const name = colorFromVariant(row);
    return Boolean(name && selected.has(name));
  });
  if (keep.length === 0) return;

  for (const variant of variants) {
    const name = colorFromVariant(variant);
    if (name && selected.has(name)) continue;
    if (variant.stockReserved > 0) continue;
    if (variant.isActive) {
      await db.productVariant.update({
        where: { id: variant.id },
        data: { isActive: false },
      });
    }
  }
}

export async function resolveVariantIdForColor(
  db: Tx | Db,
  productId: string,
  colorRaw: string | null | undefined,
) {
  const color = colorRaw ? normalizeProductColor(colorRaw) : null;
  if (!color) return null;
  const variants = await db.productVariant.findMany({
    where: { productId, isActive: true },
    select: variantColorSelect,
  });
  return variants.find((row) => colorFromVariant(row) === color)?.id ?? null;
}

/** Find or create the colour variant so a photo can be tagged without wiping other hides. */
export async function ensureColorVariant(
  db: Tx | Db,
  productId: string,
  colorRaw: string,
) {
  const color = normalizeProductColor(colorRaw);
  if (!color) return null;

  const existing = await resolveVariantIdForColor(db, productId, color);
  if (existing) return existing;

  let option = await db.productOption.findFirst({
    where: { productId, name: PRODUCT_COLOR_OPTION },
    select: { id: true },
  });
  if (!option) {
    option = await db.productOption.create({
      data: { productId, name: PRODUCT_COLOR_OPTION, sortOrder: 0 },
      select: { id: true },
    });
  }

  const meta = PRODUCT_COLORS.find((row) => row.name === color);
  const sortOrder = PRODUCT_COLORS.findIndex((row) => row.name === color);
  let value = await db.productOptionValue.findFirst({
    where: { optionId: option.id, value: color },
    select: { id: true },
  });
  if (!value) {
    value = await db.productOptionValue.create({
      data: { optionId: option.id, value: color, sortOrder: Math.max(0, sortOrder) },
      select: { id: true },
    });
  }

  const variants = await db.productVariant.findMany({
    where: { productId },
    orderBy: { createdAt: "asc" },
    select: { ...variantColorSelect, price: true, salePrice: true },
  });

  const named = variants.find((row) => colorFromVariant(row) === color);
  if (named) {
    if (!named.isActive) {
      await db.productVariant.update({
        where: { id: named.id },
        data: { isActive: true },
      });
    }
    return named.id;
  }

  const unlabeled = variants.find((row) => colorFromVariant(row) == null);
  if (unlabeled) {
    try {
      await db.variantOptionValue.create({
        data: { variantId: unlabeled.id, optionValueId: value.id },
      });
    } catch {
      // Already linked.
    }
    if (!unlabeled.isActive) {
      await db.productVariant.update({
        where: { id: unlabeled.id },
        data: { isActive: true },
      });
    }
    return unlabeled.id;
  }

  const seed = variants[0];
  if (!seed) return null;
  const sku = await uniqueSku(db, `${seed.sku.replace(/-[A-Z]{3}$/, "")}-${meta?.skuSuffix ?? "CLR"}`);
  const created = await db.productVariant.create({
    data: {
      productId,
      sku,
      price: seed.price,
      salePrice: seed.salePrice,
      stockOnHand: 0,
      isActive: true,
      optionValues: { create: [{ optionValueId: value.id }] },
    },
    select: { id: true },
  });
  return created.id;
}
