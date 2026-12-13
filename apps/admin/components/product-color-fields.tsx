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
  seedStock = 0,
  allowEmpty = false,
}: {
  value: ProductColorStock[];
  onChange: (next: ProductColorStock[]) => void;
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
          {allowEmpty
            ? "Older products keep current stock until you turn on a colour. That stock moves to the first colour you pick."
            : "Turn on each hide this SKU ships in, then set how many pieces you have."}
        </p>
      </div>
      <ul className="grid gap-2">
        {PRODUCT_COLORS.map((color) => {
          const on = selected.has(color.name);
          const stock = selected.get(color.name) ?? 0;
          return (
            <li
              key={color.id}
              className={`flex items-center gap-3 rounded-md border px-3 py-2 ${
                on ? "border-primary/40 bg-primary/5" : "border-border"
              }`}
            >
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
