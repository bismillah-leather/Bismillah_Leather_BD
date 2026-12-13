"use client";

import {
  PRODUCT_COLORS,
  colorSwatch,
  type ProductColorName,
  type ProductColorStock,
} from "@bismillah/shared";

export function ProductColorFields({
  value,
  onChange,
  photos = {},
  onPhoto,
  seedStock = 0,
  allowEmpty = false,
}: {
  value: ProductColorStock[];
  onChange: (next: ProductColorStock[]) => void;
  photos?: Partial<Record<string, string>>;
  onPhoto?: (name: ProductColorName, file: File) => void;
  seedStock?: number;
  allowEmpty?: boolean;
}) {
  const selected = new Map<ProductColorName, number>(
    value.map((row) => [row.name, row.stock]),
  );

  function toggle(name: ProductColorName) {
    if (selected.has(name)) {
      const next = value.filter((row) => row.name !== name);
      if (!next.length && !allowEmpty) return;
      onChange(next);
      return;
    }
    const first = selected.size === 0;
    onChange(
      PRODUCT_COLORS.filter((color) => selected.has(color.name) || color.name === name).map(
        (color) => ({
          name: color.name,
          stock:
            color.name === name && first
              ? Math.max(0, seedStock)
              : (selected.get(color.name) ?? 0),
        }),
      ),
    );
  }

  function setStock(name: ProductColorName, stock: string) {
    const qty = Math.max(0, Math.trunc(Number(stock) || 0));
    onChange(
      PRODUCT_COLORS.filter((color) => selected.has(color.name)).map((color) => ({
        name: color.name,
        stock: color.name === name ? qty : (selected.get(color.name) ?? 0),
      })),
    );
  }

  const total = value.reduce((sum, row) => sum + row.stock, 0);

  return (
    <div className="grid gap-3">
      <div>
        <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Colours</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Same product name. Turn on each colour, set how many pieces, and add that colour’s photo.
          The store shows that photo, price, and stock when a customer taps it.
        </p>
      </div>
      <ul className="grid gap-2">
        {PRODUCT_COLORS.map((color) => {
          const on = selected.has(color.name);
          const stock = selected.get(color.name) ?? 0;
          const src = photos[color.name];
          return (
            <li
              key={color.id}
              className={`rounded-md border px-3 py-2.5 ${
                on ? "border-primary/40 bg-primary/5" : "border-border"
              }`}
            >
              <div className="flex items-center gap-3">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(color.name)}
                    className="size-4 shrink-0 accent-primary"
                  />
                  <span
                    aria-hidden
                    className="size-5 shrink-0 rounded-full ring-1 ring-black/20"
                    style={{ background: colorSwatch(color.name) }}
                  />
                  <span className="text-sm">{color.name}</span>
                </label>
                {on ? (
                  <label className="flex shrink-0 items-center gap-2 text-[10px] tracking-wide text-muted-foreground uppercase">
                    Stock
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={stock}
                      onChange={(e) => setStock(color.name, e.target.value)}
                      className="admin-field h-9 w-[5.5rem]"
                    />
                  </label>
                ) : null}
              </div>
              {on ? (
                <label className="mt-2.5 flex cursor-pointer items-center gap-3">
                  <span className="size-14 shrink-0 overflow-hidden rounded-md bg-[#1c1814]">
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} alt="" className="size-full object-cover" />
                    ) : (
                      <span className="grid size-full place-items-center text-[9px] tracking-wide text-muted-foreground uppercase">
                        Photo
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {src ? `Change ${color.name} photo` : `Add ${color.name} photo`}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) onPhoto?.(color.name, file);
                      }}
                    />
                  </span>
                </label>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        {value.length} colour{value.length === 1 ? "" : "s"} · {total} units in total
      </p>
    </div>
  );
}
