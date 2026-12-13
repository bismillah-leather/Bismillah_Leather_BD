import { describe, expect, it } from "vitest";
import {
  defaultColorStocks,
  guessColorsFromProductName,
  normalizeProductColor,
  parseColorStocks,
} from "./colors";

describe("normalizeProductColor", () => {
  it("accepts the store palette and the mustard misspelling", () => {
    expect(normalizeProductColor("black")).toBe("Black");
    expect(normalizeProductColor("Chocolate")).toBe("Chocolate");
    expect(normalizeProductColor("mastard")).toBe("Mustard");
    expect(normalizeProductColor("Olive")).toBe("Olive");
    expect(normalizeProductColor("navy")).toBe("Blue");
    expect(normalizeProductColor("pink")).toBeNull();
  });
});

describe("parseColorStocks", () => {
  it("keeps palette order and drops unknown colours", () => {
    expect(
      parseColorStocks([
        { name: "Mustard", stock: 2 },
        { color: "Black", qty: 8 },
        { name: "Pink", stock: 3 },
      ]),
    ).toEqual([
      { name: "Black", stock: 8 },
      { name: "Mustard", stock: 2 },
    ]);
  });

  it("returns null when the payload is not a list", () => {
    expect(parseColorStocks(undefined)).toBeNull();
    expect(defaultColorStocks(12)).toEqual([{ name: "Black", stock: 12 }]);
  });
});

describe("guessColorsFromProductName", () => {
  it("does not invent Black for a nameless colour", () => {
    expect(guessColorsFromProductName("Mini Magnetic Short Wallet", 9)).toEqual([]);
  });

  it("maps an older brown name onto Chocolate and keeps stock", () => {
    expect(guessColorsFromProductName("Brown Long Wallet", 7)).toEqual([
      { name: "Chocolate", stock: 7 },
    ]);
  });
});
