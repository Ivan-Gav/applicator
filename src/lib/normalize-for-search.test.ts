import { describe, expect, it } from "vitest";
import { includesNormalized, normalizeForSearch } from "./normalize-for-search";

describe("normalizeForSearch", () => {
  it.each([
    ["München", "munchen"],
    ["ZÜRICH", "zurich"],
    ["Weißenfels", "weissenfels"],
    ["Kraków", "krakow"],
    ["Łódź", "lodz"],
    ["Tromsø", "tromso"],
    ["İstanbul", "istanbul"],
    ["Кёльн", "кельн"],
    ["МЮНХЕН", "мюнхен"],
  ])("normalizes %j to %j", (text, normalized) => {
    expect(normalizeForSearch(text)).toBe(normalized);
  });

  it("turns punctuation and runs of spaces into one space, and trims", () => {
    expect(normalizeForSearch("  Neustadt a.d.  Weinstraße ")).toBe("neustadt a d weinstrasse");
    expect(normalizeForSearch("Frankfurt (Oder)")).toBe("frankfurt oder");
    expect(normalizeForSearch("Saint-Étienne")).toBe("saint etienne");
  });
});

describe("includesNormalized", () => {
  it("finds text whatever the case and accents on either side", () => {
    expect(includesNormalized("Lindgrün Health", "LINDGRUN")).toBe(true);
    expect(includesNormalized("Lindgrun Health", "lindgrün")).toBe(true);
    expect(includesNormalized("Lindgrün Health", "globex")).toBe(false);
  });

  it("finds a blank search in every text", () => {
    expect(includesNormalized("", "  ")).toBe(true);
  });
});
