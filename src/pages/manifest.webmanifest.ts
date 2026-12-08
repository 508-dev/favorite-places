import type { APIRoute } from "astro";
import { siteConfig } from "../data/site";

export const GET: APIRoute = () =>
  new Response(
    JSON.stringify({
      id: "/",
      name: siteConfig.siteName,
      short_name: siteConfig.appShortName ?? siteConfig.siteName,
      description: siteConfig.siteDescription,
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#fffaf2",
      theme_color: siteConfig.appThemeColor,
      icons: [192, 512].map((size) => ({
        src: `/icons/saved-guides-${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose: "any maskable",
      })),
    }),
    { headers: { "Content-Type": "application/manifest+json" } },
  );
