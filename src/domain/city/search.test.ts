import { describe, expect, it } from "vitest";
import type { City } from "./model";
import type { CityMatch } from "./model";
import { findAlternateNameMatches, buildCityIndex, describePlace, searchCities } from "./search";

function buildCity(overrides: Partial<City> & Pick<City, "id" | "name">): City {
  return {
    countryCode: "DE",
    country: "Germany",
    region: null,
    district: null,
    population: 10_000,
    alternateNames: [],
    ...overrides,
  };
}

const munich = buildCity({
  id: 1,
  name: "Munich",
  region: "Bavaria",
  population: 1_260_000,
  alternateNames: ["Munchen", "München", "Muenchen", "Monaco di Baviera", "Мюнхен"],
});
const cologne = buildCity({
  id: 2,
  name: "Köln",
  region: "North Rhine-Westphalia",
  population: 1_024_000,
  alternateNames: ["Cologne", "Koeln"],
});
const muenster = buildCity({ id: 3, name: "Münster", population: 315_000 });
const frankfurtMain = buildCity({
  id: 4,
  name: "Frankfurt am Main",
  region: "Hesse",
  population: 650_000,
  alternateNames: ["Frankfurt"],
});
const frankfurtOder = buildCity({
  id: 5,
  name: "Frankfurt (Oder)",
  region: "Brandenburg",
  population: 57_000,
  alternateNames: ["Frankfurt"],
});
const brestFrance = buildCity({
  id: 6,
  name: "Brest",
  countryCode: "FR",
  country: "France",
  region: "Brittany",
  population: 140_000,
});
const brestBelarus = buildCity({
  id: 7,
  name: "Brest",
  countryCode: "BY",
  country: "Belarus",
  region: "Brest Region",
  population: 340_000,
});
const walldorfBaden = buildCity({
  id: 8,
  name: "Walldorf",
  region: "Baden-Württemberg",
  population: 14_800,
});
const walldorfThuringia = buildCity({
  id: 9,
  name: "Walldorf",
  region: "Thuringia",
  population: 2_300,
});
const neustadtWeinstrasse = buildCity({
  id: 10,
  name: "Neustadt an der Weinstraße",
  region: "Rhineland-Palatinate",
  population: 54_000,
  alternateNames: ["Neustadt"],
});
// Goes by "Neustadt" too, its historical German name.
const baiaMare = buildCity({
  id: 11,
  name: "Baia Mare",
  countryCode: "RO",
  country: "Romania",
  population: 123_000,
  alternateNames: ["Neustadt", "Frauenbach"],
});

const index = buildCityIndex([
  munich,
  cologne,
  muenster,
  frankfurtMain,
  frankfurtOder,
  brestFrance,
  brestBelarus,
  walldorfBaden,
  walldorfThuringia,
  neustadtWeinstrasse,
  baiaMare,
]);

const LIMIT = 10;

function findNames(search: string) {
  return searchCities(index, search, LIMIT).map(({ id }) => id);
}

describe("searchCities", () => {
  it("finds a city by its German and its English name, as the one canonical entry", () => {
    expect(searchCities(index, "München", LIMIT)).toEqual([
      {
        id: munich.id,
        name: "Munich",
        country: "Germany",
        region: "Bavaria",
        district: null,
        matchedName: "München",
      },
    ]);
    expect(searchCities(index, "Munich", LIMIT)).toEqual([
      expect.objectContaining({ id: munich.id, name: "Munich", matchedName: null }),
    ]);
    expect(findNames("Cologne")).toEqual([cologne.id]);
    expect(findNames("Köln")).toEqual([cologne.id]);
  });

  it("finds a city by its Cyrillic name", () => {
    expect(searchCities(index, "мюнх", LIMIT)).toEqual([
      expect.objectContaining({ id: munich.id, name: "Munich", matchedName: "Мюнхен" }),
    ]);
  });

  it.each(["münchen", "MÜNCHEN", "munchen", "  Munchen "])(
    "ignores accents, case and outer spaces in %j",
    (search) => {
      expect(findNames(search)).toEqual([munich.id]);
    },
  );

  it("keeps same-named cities of different countries apart", () => {
    expect(searchCities(index, "Brest", LIMIT)).toEqual([
      expect.objectContaining({ id: brestBelarus.id, country: "Belarus" }),
      expect.objectContaining({ id: brestFrance.id, country: "France" }),
    ]);
  });

  it("puts exact names first, then names starting with the search, then words within, each by population", () => {
    // "Mün": Munich via "München" and Münster start with it; Munich is larger.
    expect(findNames("mün")).toEqual([munich.id, muenster.id]);
    // "Frankfurt" is an exact alternate name of both, so the larger leads.
    expect(findNames("frankfurt")).toEqual([frankfurtMain.id, frankfurtOder.id]);
    // A word inside the name: "Weinstraße", "Oder".
    expect(findNames("weinstr")).toEqual([neustadtWeinstrasse.id]);
    expect(findNames("oder")).toEqual([frankfurtOder.id]);
  });

  it("puts cities whose own name matches before those found by another name only", () => {
    // Baia Mare is larger, but only its historical name is "Neustadt".
    expect(findNames("neustadt")).toEqual([neustadtWeinstrasse.id, baiaMare.id]);
  });

  it("reports the other name it was found by as typed, accents included", () => {
    expect(searchCities(index, "München", LIMIT)[0]?.matchedName).toBe("München");
    expect(searchCities(index, "Munchen", LIMIT)[0]?.matchedName).toBe("Munchen");
  });

  it("prefers the canonical name to report when it matches as well as an alternate", () => {
    expect(searchCities(index, "Köln", LIMIT)[0]?.matchedName).toBeNull();
    expect(searchCities(index, "Koeln", LIMIT)[0]?.matchedName).toBe("Koeln");
  });

  it("finds nothing for a name the list does not know, or a blank search", () => {
    expect(findNames("Waldbronn")).toEqual([]);
    expect(findNames("   ")).toEqual([]);
  });

  it("returns at most `limit` cities", () => {
    expect(searchCities(index, "m", 1)).toHaveLength(1);
  });
});

describe("findAlternateNameMatches", () => {
  it("finds a city stored by its canonical name by another of its names, from a word's start", () => {
    expect(findAlternateNameMatches(index, "Munich", "Germany", "мюнх")).toBe(true);
    expect(findAlternateNameMatches(index, "munich", "DE", "baviera")).toBe(true);
  });

  it("does not match inside a word", () => {
    expect(findAlternateNameMatches(index, "Munich", "Germany", "nchen")).toBe(false);
  });

  it("needs a country the list knows", () => {
    expect(findAlternateNameMatches(index, "Munich", null, "München")).toBe(false);
    expect(findAlternateNameMatches(index, "Munich", "Deutschland", "München")).toBe(false);
  });

  it("needs the city in that country", () => {
    expect(findAlternateNameMatches(index, "Munich", "France", "München")).toBe(false);
  });

  it("needs the city stored by its canonical name", () => {
    expect(findAlternateNameMatches(index, "München", "Germany", "Monaco")).toBe(false);
  });

  it("gives no other names to a name that several cities of the country share", () => {
    const twins = buildCityIndex([
      buildCity({ id: 20, name: "Altdorf", region: "Bavaria", alternateNames: ["Alt"] }),
      buildCity({ id: 21, name: "Altdorf", region: "Bavaria", alternateNames: ["Old"] }),
    ]);

    expect(findAlternateNameMatches(twins, "Altdorf", "Germany", "Old")).toBe(false);
  });
});

describe("describePlace", () => {
  function buildMatch(overrides: Partial<CityMatch> & Pick<CityMatch, "id">): CityMatch {
    return {
      name: "Altdorf",
      country: "Germany",
      region: "Bavaria",
      district: null,
      matchedName: null,
      ...overrides,
    };
  }

  it("gives region and country", () => {
    const match = buildMatch({ id: 1, district: "Lower Bavaria" });

    expect(describePlace(match, [match])).toEqual(["Bavaria", "Germany"]);
  });

  it("adds the district when another match shares name and region", () => {
    const lower = buildMatch({ id: 1, district: "Lower Bavaria" });
    const middle = buildMatch({ id: 2, district: "Middle Franconia" });

    expect(describePlace(lower, [lower, middle])).toEqual(["Lower Bavaria", "Bavaria", "Germany"]);
  });

  it("leaves out what is unknown", () => {
    const match = buildMatch({ id: 1, region: null });

    expect(describePlace(match, [match])).toEqual(["Germany"]);
  });
});
