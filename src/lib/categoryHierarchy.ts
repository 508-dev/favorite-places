import { getTagComparisonValue } from "./placeTags";

const families = [
  "Art museum",
  "History museum",
  "Museum",
  "Restaurant",
  "Hotel",
  "Market",
  "Church",
  "Temple",
  "Gallery",
  "Bakery",
  "Cafe",
];

const aliases: Record<string, string[]> = {
  "national-park": ["Park"],
  "city-park": ["Park"],
  "state-park": ["Park"],
  "country-park": ["Park"],
  "dog-park": ["Park"],
  "cocktail-bar": ["Bar"],
  "wine-bar": ["Bar"],
  "sports-bar": ["Bar"],
  "gay-bar": ["Bar"],
  "hookah-bar": ["Bar"],
  "live-music-bar": ["Bar"],
  "lounge-bar": ["Bar"],
  "stand-bar": ["Bar"],
  "tapas-bar": ["Bar"],
  "tiki-bar": ["Bar"],
  "beer-hall": ["Bar"],
  pub: ["Bar"],
  brewpub: ["Bar"],
  "bar-grill": ["Bar", "Restaurant"],
  bistro: ["Restaurant"],
  diner: ["Restaurant"],
  "steak-house": ["Restaurant"],
  pizzeria: ["Restaurant"],
  "noodle-shop": ["Restaurant"],
  "soba-noodle-shop": ["Restaurant"],
  "udon-noodle-shop": ["Restaurant"],
  "coffee-shop": ["Cafe"],
  "espresso-bar": ["Cafe"],
  "pastry-shop": ["Bakery"],
  cathedral: ["Church"],
  basilica: ["Church"],
};

export function getCategoryParents(category: string | null | undefined): string[] {
  if (!category) return [];
  const key = getTagComparisonValue(category);
  return [
    ...(Object.hasOwn(aliases, key) ? aliases[key] : []),
    ...families.filter((family) => key.endsWith(`-${getTagComparisonValue(family)}`)),
  ];
}

// A guide can carry a more specific category in a curated tag than in its primary category.
export function getPlaceCategoryParents(
  category: string | null | undefined,
  tags: string[],
): string[] {
  const parents = new Set(getCategoryParents(category));
  for (const tag of tags) {
    const key = getTagComparisonValue(tag);
    // Free-form location tags such as "Hyde Park" also end in category words.
    if (Object.hasOwn(aliases, key) || key.endsWith("-restaurant") || key.endsWith("-museum")) {
      for (const parent of getCategoryParents(tag)) parents.add(parent);
    }
  }
  return [...parents];
}
