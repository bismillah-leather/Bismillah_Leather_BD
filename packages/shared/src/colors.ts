export const PRODUCT_COLOR_OPTION = "Color";

export const PRODUCT_COLORS = [
  { id: "black", name: "Black", hex: "#161616", skuSuffix: "BLK" },
  { id: "chocolate", name: "Chocolate", hex: "#4e2e1a", skuSuffix: "CHO" },
  { id: "blue", name: "Blue", hex: "#1f3d6b", skuSuffix: "BLU" },
  { id: "olive", name: "Olive", hex: "#5c5a32", skuSuffix: "OLV" },
  { id: "mustard", name: "Mustard", hex: "#c5a028", skuSuffix: "MUS" },
] as const;

export type ProductColorName = (typeof PRODUCT_COLORS)[number]["name"];

export type ProductColorStock = {
  name: ProductColorName;
  stock: number;
};

export type ProductColorOption = {
  name: string;
  sku?: string;
  stockQty: number;
  inStock: boolean;
  images: readonly string[];
};

const ALIASES: Record<string, ProductColorName> = {
  black: "Black",
  chocolate: "Chocolate",
  choc: "Chocolate",
  blue: "Blue",
  navy: "Blue",
  olive: "Olive",
  mustard: "Mustard",
  mastard: "Mustard",
};

export function normalizeProductColor(input: string): ProductColorName | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const exact = PRODUCT_COLORS.find((color) => color.name.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact.name;
  return ALIASES[trimmed.toLowerCase().replace(/[^a-z]/g, "")] ?? null;
}

export function productColorMeta(name: string) {
  const canonical = normalizeProductColor(name);
  return PRODUCT_COLORS.find((color) => color.name === canonical) ?? null;
}

export function colorSwatch(name: string) {
  return productColorMeta(name)?.hex ?? "#8a8178";
}

export function parseColorStocks(raw: unknown): ProductColorStock[] | null {
  if (!Array.isArray(raw)) return null;
  const byName = new Map<ProductColorName, number>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const nameRaw =
      typeof record.name === "string"
        ? record.name
        : typeof record.color === "string"
          ? record.color
          : "";
    const name = normalizeProductColor(nameRaw);
    if (!name) continue;
    const stockRaw = record.stock ?? record.qty ?? record.stockQty;
    const stock = typeof stockRaw === "number" ? stockRaw : Number(stockRaw);
    if (!Number.isInteger(stock) || stock < 0) continue;
    byName.set(name, stock);
  }
  return PRODUCT_COLORS.filter((color) => byName.has(color.name)).map((color) => ({
    name: color.name,
    stock: byName.get(color.name) ?? 0,
  }));
}

export function defaultColorStocks(stock = 10): ProductColorStock[] {
  const qty = Number.isInteger(stock) && stock >= 0 ? stock : 0;
  return [{ name: "Black", stock: qty }];
}

/** Infer palette colours from an older product name. Does not invent Black. */
export function guessColorsFromProductName(name: string, stock = 0): ProductColorStock[] {
  const n = name.toLowerCase();
  const hits = PRODUCT_COLORS.filter(
    (color) => n.includes(color.id) || n.includes(color.name.toLowerCase()),
  ).map((color) => color.name);
  if (!hits.includes("Chocolate") && /(brown|tan|cognac|espresso)/.test(n)) {
    hits.push("Chocolate");
  }
  const qty = Number.isInteger(stock) && stock >= 0 ? stock : 0;
  return PRODUCT_COLORS.filter((color) => hits.includes(color.name)).map((color, index) => ({
    name: color.name,
    stock: index === 0 ? qty : 0,
  }));
}
