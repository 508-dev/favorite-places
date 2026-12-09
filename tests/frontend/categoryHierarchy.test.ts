import { expect, test } from "vitest";
import { getCategoryParents, getPlaceCategoryParents } from "../../src/lib/categoryHierarchy";

test("broad guide categories include subtypes without beverage and food bar collisions", () => {
  expect(getCategoryParents("Car park")).not.toContain("Park");
  expect(getCategoryParents("City park")).toEqual(["Park"]);
  expect(getCategoryParents("Cocktail bar")).toContain("Bar");
  expect(getCategoryParents("Espresso bar")).toEqual(["Cafe"]);
  expect(getCategoryParents("Poke bar")).not.toContain("Bar");
  expect(getCategoryParents("Korean barbecue restaurant")).toEqual(["Restaurant"]);
  expect(getCategoryParents("Modern art museum")).toEqual(["Art museum", "Museum"]);
});

test("secondary type tags contribute parents even with no primary category", () => {
  expect(getPlaceCategoryParents(null, ["cocktail-bar", "wine-bar", "lively"])).toEqual(["Bar"]);
  expect(getPlaceCategoryParents("Coffee shop", ["quiet", "hyde-park", "chelsea-market"])).toEqual([
    "Cafe",
  ]);
});
