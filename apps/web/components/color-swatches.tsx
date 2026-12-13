"use client";

import { colorSwatch } from "@bismillah/shared";

export type ColorSwatchOption = {
  name: string;
  inStock?: boolean;
};

export function ColorSwatches({
  options,
  value,
  onChange,
  size = "md",
}: {
  options: readonly ColorSwatchOption[];
  value: string;
  onChange: (name: string) => void;
  size?: "sm" | "md";
}) {
  if (!options.length) return null;

  const box = size === "sm" ? "size-5" : "size-8";

  return (
    <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Colour">
      {options.map((option) => {
        const active = option.name === value;
        const sold = option.inStock === false;
        return (
          <button
            key={option.name}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.name}
            title={option.name}
            onClick={() => onChange(option.name)}
            className={`group/swatch relative shrink-0 rounded-full ${box} ${
              sold ? "opacity-40" : ""
            }`}
          >
            <span
              aria-hidden
              className={`block size-full rounded-full ring-1 ring-black/15 ${
                active ? "outline outline-2 outline-offset-2 outline-neutral-950" : ""
              }`}
              style={{ background: colorSwatch(option.name) }}
            />
            <span className="pointer-events-none absolute bottom-[calc(100%+0.4rem)] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md bg-neutral-950 px-2 py-1 text-[10px] tracking-[0.12em] text-white uppercase opacity-0 shadow-sm transition group-hover/swatch:opacity-100 group-focus-visible/swatch:opacity-100">
              {option.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
