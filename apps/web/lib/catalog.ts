import { getPrisma } from "@bismillah/db";
import {
  PRODUCT_COLOR_OPTION,
  PRODUCT_COLORS,
  normalizeProductColor,
  productBySlug as showcaseBySlug,
  SHOWCASE_PRODUCTS,
  type LeatherTone,
  type ProductColorOption,
  type ProductKind,
  type ShowcaseProduct,
} from "@bismillah/shared";
import { cache } from "react";
import { remember } from "./remember";

export function productSeoDescription(
  name: string,
  description?: string | null,
  seoDescription?: string | null,
  fallbackBlurb?: string | null,
) {
  const text =
    description?.trim() ||
    seoDescription?.trim() ||
    fallbackBlurb?.trim() ||
    `${name} — genuine leather from Bismillah Leather, Mirpur-10, Dhaka. Cash on delivery across Bangladesh.`;
  return text;
}

type DbVariant = {
  id: string;
  sku: string;
  price: bigint;
  salePrice: bigint | null;
  stockOnHand: number;
  stockReserved: number;
  optionValues: Array<{ optionValue: { value: string; option: { name: string } } }>;
};

type DbProductRow = {
  id: string;
  name: string;
  slug: string;
  description: string;
  seoDescription: string | null;
  ogImageKey: string | null;
  isNew: boolean;
  ratingAvg: { toNumber(): number } | number;
  ratingCount: number;
  primaryCategory: { slug: string; path: string };
  variants: DbVariant[];
  media: Array<{ type: string; storageKey: string; sortOrder: number; variantId: string | null }>;
};

function inferKind(categorySlug: string): ProductKind {
  return categorySlug.includes("belt") ? "belt" : "wallet";
}

function inferTone(name: string, colors: readonly string[], fallback?: LeatherTone): LeatherTone {
  const n = `${name} ${colors.join(" ")}`.toLowerCase();
  if (n.includes("brown") || n.includes("buffalo") || n.includes("olive")) return "brown";
  if (n.includes("tan") || n.includes("mustard")) return "tan";
  if (n.includes("cognac") || n.includes("chocolate") || n.includes("espresso")) return "cognac";
  if (n.includes("black") || n.includes("blue")) return "black";
  return fallback ?? "black";
}

function variantColor(variant: DbVariant) {
  const hit = variant.optionValues.find((row) => row.optionValue.option.name === PRODUCT_COLOR_OPTION);
  if (!hit) return null;
  return normalizeProductColor(hit.optionValue.value) ?? hit.optionValue.value;
}

function mapRow(row: DbProductRow): ShowcaseProduct {
  const fallback = showcaseBySlug(row.slug);
  const variant = row.variants[0];
  const images = row.media
    .filter((m) => m.type === "image")
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const shared = images
    .filter((m) => !m.variantId)
    .map((m) => m.storageKey)
    .filter((src) => Boolean(src?.trim()));
  const byVariant = new Map<string, string[]>();
  for (const shot of images) {
    if (!shot.variantId || !shot.storageKey?.trim()) continue;
    const list = byVariant.get(shot.variantId) ?? [];
    list.push(shot.storageKey);
    byVariant.set(shot.variantId, list);
  }

  const colored = row.variants
    .map((item) => ({ item, name: variantColor(item) }))
    .filter((row): row is { item: DbVariant; name: string } => Boolean(row.name));
  const orderedNames: string[] = PRODUCT_COLORS.map((color) => color.name).filter((name) =>
    colored.some((row) => row.name === name),
  );
  const extraNames = colored.map((row) => row.name).filter((name) => !orderedNames.includes(name));
  const colorNames = orderedNames.length || extraNames.length ? [...orderedNames, ...extraNames] : [];

  const colorOptions: ProductColorOption[] = colorNames.map((name) => {
    const match = colored.find((row) => row.name === name)?.item;
    const free = match ? Math.max(0, match.stockOnHand - match.stockReserved) : 0;
    const own = match ? (byVariant.get(match.id) ?? []) : [];
    return {
      name,
      sku: match?.sku,
      stockQty: free,
      inStock: free > 0,
      images: own.length ? own : shared,
    };
  });

  const gallery = [
    ...shared,
    ...colorOptions.flatMap((option) => option.images),
  ].filter((src, index, list) => src && list.indexOf(src) === index);
  const cover =
    shared[0] ||
    gallery[0] ||
    row.ogImageKey ||
    fallback?.image ||
    "/catalog/wallet-black-long.jpg";
  const video = row.media.find((m) => m.type === "video");
  const categorySlug = row.primaryCategory.slug || row.primaryCategory.path;
  const totalFree = row.variants.reduce(
    (sum, item) => sum + Math.max(0, item.stockOnHand - item.stockReserved),
    0,
  );
  const colors = colorNames.length ? colorNames : (fallback?.colors ?? ["Black"]);

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    sku: variant?.sku ?? fallback?.sku ?? `BL-${row.slug.slice(0, 8).toUpperCase()}`,
    categorySlug,
    pricePaisa: variant?.price ?? fallback?.pricePaisa ?? 0n,
    salePaisa: variant?.salePrice ?? fallback?.salePaisa ?? null,
    image: cover,
    images: gallery.length > 0 ? gallery : [cover],
    colors,
    colorOptions: colorOptions.length
      ? colorOptions
      : colors.map((name) => ({
          name,
          sku: variant?.sku,
          stockQty: totalFree,
          inStock: totalFree > 0,
          images: gallery.length ? gallery : [cover],
        })),
    tone: inferTone(row.name, colors, fallback?.tone),
    kind: fallback?.kind ?? inferKind(categorySlug),
    inStock: totalFree > 0,
    stockQty: totalFree,
    isNew: row.isNew,
    blurb: productSeoDescription(row.name, row.description, row.seoDescription, fallback?.blurb),
    highlights: fallback?.highlights,
    videoUrl: video?.storageKey || fallback?.videoUrl || null,
    ratingAvg: typeof row.ratingAvg === "number" ? row.ratingAvg : Number(row.ratingAvg),
    ratingCount: row.ratingCount,
  };
}

const productSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  seoDescription: true,
  ogImageKey: true,
  isNew: true,
  ratingAvg: true,
  ratingCount: true,
  primaryCategory: { select: { slug: true, path: true } },
  variants: {
    where: { isActive: true },
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      sku: true,
      price: true,
      salePrice: true,
      stockOnHand: true,
      stockReserved: true,
      optionValues: {
        select: { optionValue: { select: { value: true, option: { select: { name: true } } } } },
      },
    },
  },
  media: {
    orderBy: { sortOrder: "asc" as const },
    select: { type: true, storageKey: true, sortOrder: true, variantId: true },
  },
} as const;

export const listPublishedProducts = cache(async (): Promise<ShowcaseProduct[]> => {
  return remember("published-products", 2_000, async () => {
    try {
      const prisma = getPrisma();
      const rows = await prisma.product.findMany({
        where: { deletedAt: null, status: "published" },
        orderBy: [
          { isNew: "desc" },
          { isFeatured: "desc" },
          { soldCount: "desc" },
          { updatedAt: "desc" },
        ],
        select: productSelect,
      });
      if (rows.length === 0) return [...SHOWCASE_PRODUCTS];
      return rows.map(mapRow);
    } catch {
      return [...SHOWCASE_PRODUCTS];
    }
  });
});

export const getPublishedProduct = cache(
  async (slug: string): Promise<ShowcaseProduct | undefined> => {
    try {
      const prisma = getPrisma();
      const row = await prisma.product.findFirst({
        where: { slug, deletedAt: null, status: "published" },
        select: productSelect,
      });
      if (row) return mapRow(row);
    } catch {
      // fall through
    }
    return showcaseBySlug(slug);
  },
);

export async function productsByCategorySlug(categorySlug: string): Promise<ShowcaseProduct[]> {
  const all = await listPublishedProducts();
  return all.filter((p) => p.categorySlug === categorySlug);
}

export async function searchCatalog(query: string): Promise<ShowcaseProduct[]> {
  const needle = query.trim().toLowerCase();
  const all = await listPublishedProducts();
  if (!needle) return all;
  return all.filter((product) => {
    if (product.categorySlug === needle || product.kind === needle) return true;
    const haystack =
      `${product.name} ${product.sku} ${product.blurb} ${product.categorySlug} ${product.kind} ${product.colors.join(" ")}`.toLowerCase();
    return haystack.includes(needle);
  });
}
