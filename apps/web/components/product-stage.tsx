"use client";

import { type ProductView } from "@bismillah/shared";
import { useMemo, useState } from "react";
import { ProductBuy } from "./product-buy";
import { ProductGallery } from "./product-gallery";

export function ProductStage({
  product,
  categoryLabel,
}: {
  product: ProductView;
  categoryLabel: string;
}) {
  const options = product.colorOptions ?? [];
  const initial = useMemo(
    () => options.find((option) => option.inStock)?.name ?? options[0]?.name ?? product.colors[0] ?? "Black",
    [options, product.colors],
  );
  const [color, setColor] = useState(initial);
  const selected = options.find((option) => option.name === color) ?? options[0];
  const images =
    selected?.images?.length ? [...selected.images] : [product.image];

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-12">
      <ProductGallery
        images={images}
        alt={`${product.name} — ${color}`}
        slug={product.slug}
        isNew={product.isNew}
      />
      <ProductBuy
        product={product}
        categoryLabel={categoryLabel}
        color={color}
        onColorChange={setColor}
      />
    </div>
  );
}
