import { getPrisma } from "@bismillah/db";
import { getActiveAdmin } from "@/lib/admin-auth";
import { requestStoreOrigin } from "@/lib/media-url";
import { noStoreJson } from "@/lib/no-store";
import { resolveVariantIdForColor } from "@/lib/product-colors";
import { imageExtension, storeUploadedImage } from "@/lib/store-upload";
import { forgetAdminLists } from "@/lib/ttl-cache";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 30;

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_IMAGES = 24;

function publicSrc(url: string, origin: string) {
  return url.startsWith("/") && origin ? `${origin}${url}` : url;
}

async function refreshOgImage(productId: string) {
  const prisma = getPrisma();
  const cover = await prisma.productMedia.findFirst({
    where: { productId, type: "image" },
    orderBy: { sortOrder: "asc" },
    select: { storageKey: true },
  });
  await prisma.product.update({
    where: { id: productId },
    data: { ogImageKey: cover?.storageKey ?? null },
  });
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const admin = await getActiveAdmin();
  if (!admin) return noStoreJson({ error: "Unauthorized." }, 401);

  const { id } = await ctx.params;
  const prisma = getPrisma();
  const product = await prisma.product.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, name: true, slug: true, ogImageKey: true },
  });
  if (!product) return noStoreJson({ error: "Product not found." }, 404);

  const imageCount = await prisma.productMedia.count({
    where: { productId: id, type: "image" },
  });
  if (imageCount >= MAX_IMAGES) {
    return noStoreJson({ error: "This product already has 24 photos." }, 400);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return noStoreJson({ error: "Expected a photo upload." }, 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return noStoreJson({ error: "Choose an image file." }, 400);
  }
  const ext = imageExtension(file);
  if (!ext) {
    return noStoreJson({ error: "Use JPG, PNG, WebP, AVIF, or GIF." }, 400);
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return noStoreJson({ error: "Photo must be under 8 MB." }, 400);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const key = `products/${product.slug}/${Date.now().toString(36)}.${ext}`;

  let url: string;
  try {
    url = await storeUploadedImage(key, bytes, file.type || `image/${ext}`);
  } catch (error) {
    console.error("[admin] product image upload failed:", error);
    const message = error instanceof Error ? error.message : "Could not store the photo.";
    const status = message.includes("not set up") ? 503 : 502;
    return noStoreJson(
      { error: status === 503 ? message : "Could not store the photo." },
      status,
    );
  }

  const last = await prisma.productMedia.findFirst({
    where: { productId: id, type: "image" },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  const colorField = form.get("color");
  const variantField = form.get("variantId");
  const color = typeof colorField === "string" ? colorField : "";
  let variantId =
    typeof variantField === "string" && variantField.trim() ? variantField.trim() : null;
  if (!variantId && color) {
    variantId = await resolveVariantIdForColor(prisma, id, color);
  }
  if (variantId) {
    const belongs = await prisma.productVariant.findFirst({
      where: { id: variantId, productId: id },
      select: { id: true },
    });
    if (!belongs) {
      return noStoreJson({ error: "That colour is not on this product." }, 400);
    }
  }

  const created = await prisma.productMedia.create({
    data: {
      productId: id,
      variantId,
      type: "image",
      storageKey: url,
      alt: color ? `${product.name} — ${color}` : product.name,
      sortOrder: (last?.sortOrder ?? -1) + 1,
      processingStatus: "ready",
    },
    select: { id: true, storageKey: true, sortOrder: true, variantId: true },
  });

  if (!product.ogImageKey) {
    await prisma.product.update({
      where: { id },
      data: { ogImageKey: url },
    });
  }

  await prisma.auditLog.create({
    data: {
      actorId: admin.sub,
      action: "product.image_add",
      entityType: "Product",
      entityId: id,
      after: { mediaId: created.id, url },
    },
  });

  forgetAdminLists();
  const origin = await requestStoreOrigin();
  return noStoreJson({
    ok: true,
    url,
    src: publicSrc(url, origin),
    mediaId: created.id,
    sortOrder: created.sortOrder,
    variantId: created.variantId,
  });
}

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const admin = await getActiveAdmin();
  if (!admin) return noStoreJson({ error: "Unauthorized." }, 401);

  const { id } = await ctx.params;
  const mediaId = new URL(request.url).searchParams.get("mediaId")?.trim() ?? "";
  if (!mediaId) {
    return noStoreJson({ error: "mediaId is required." }, 400);
  }

  const prisma = getPrisma();
  const media = await prisma.productMedia.findFirst({
    where: { id: mediaId, productId: id, type: "image" },
    select: { id: true, storageKey: true },
  });
  if (!media) return noStoreJson({ error: "Photo not found." }, 404);

  await prisma.productMedia.delete({ where: { id: media.id } });
  await refreshOgImage(id);

  await prisma.auditLog.create({
    data: {
      actorId: admin.sub,
      action: "product.image_delete",
      entityType: "Product",
      entityId: id,
      before: { mediaId: media.id, url: media.storageKey },
    },
  });

  forgetAdminLists();
  return noStoreJson({ ok: true, removed: media.id });
}

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const admin = await getActiveAdmin();
  if (!admin) return noStoreJson({ error: "Unauthorized." }, 401);

  const { id } = await ctx.params;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return noStoreJson({ error: "Invalid JSON." }, 400);
  }

  const mediaId = typeof body.mediaId === "string" ? body.mediaId.trim() : "";
  if (!mediaId) return noStoreJson({ error: "mediaId is required." }, 400);

  const prisma = getPrisma();
  const media = await prisma.productMedia.findFirst({
    where: { id: mediaId, productId: id, type: "image" },
    select: { id: true },
  });
  if (!media) return noStoreJson({ error: "Photo not found." }, 404);

  let variantId: string | null = null;
  if (typeof body.variantId === "string" && body.variantId.trim()) {
    variantId = body.variantId.trim();
  } else if (typeof body.color === "string" && body.color.trim()) {
    variantId = await resolveVariantIdForColor(prisma, id, body.color);
    if (!variantId) return noStoreJson({ error: "Save that colour on the product first." }, 400);
  }

  if (variantId) {
    const belongs = await prisma.productVariant.findFirst({
      where: { id: variantId, productId: id },
      select: { id: true },
    });
    if (!belongs) return noStoreJson({ error: "That colour is not on this product." }, 400);
  }

  await prisma.productMedia.update({
    where: { id: media.id },
    data: { variantId },
  });
  await refreshOgImage(id);
  forgetAdminLists();
  return noStoreJson({ ok: true, mediaId: media.id, variantId });
}
