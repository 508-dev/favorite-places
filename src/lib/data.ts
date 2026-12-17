import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Guide, GuideManifest } from "./types";

// Only keep the directory in memory. Guide pages load their own records at render time.
const generatedDir = join(process.cwd(), "src/data/generated");
const manifests: GuideManifest[] = JSON.parse(
  readFileSync(join(generatedDir, "manifests.json"), "utf-8"),
);

const countryNameAliases: Record<string, string> = {
  "2 Chome1917 RS-ONE 1F": "Japan",
  Korea: "South Korea",
  "New York": "United States",
  Okinawa: "Japan",
  "Singapore 238252": "Singapore",
  UAE: "United Arab Emirates",
  UK: "United Kingdom",
  USA: "United States",
  モナコ: "Monaco",
};

const countryNameBySlug: Record<string, string> = {
  seychelles: "Seychelles",
};

export function getDisplayCountryName(guide: Pick<Guide, "slug" | "country_name">): string {
  if (guide.slug in countryNameBySlug) {
    return countryNameBySlug[guide.slug];
  }

  return countryNameAliases[guide.country_name] ?? guide.country_name;
}

export function getGuideManifests(): GuideManifest[] {
  return manifests
    .map((guide) => ({ ...guide, country_name: getDisplayCountryName(guide) }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function getGuideBySlug(slug: string): Guide | undefined {
  if (!manifests.some((guide) => guide.slug === slug)) return undefined;
  return JSON.parse(readFileSync(join(generatedDir, "lists", `${slug}.json`), "utf-8"));
}
