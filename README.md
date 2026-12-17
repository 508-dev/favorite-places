# Favorite Places

Static-first travel guides built from Google Maps saved lists.

Favorite Places turns personal saved lists into a small shareable site: guide pages, searchable place cards, map views, top picks, tags, notes, and lightweight theming. It is designed as a template app with user-owned content kept in a separate `site/` pack.

## What You Get

- An Astro static site for browsing guides and places
- A Python + `uv` data pipeline for importing Google Maps and Wanderlog lists
- A `site/` overlay for your config, theme, source lists, raw data, overrides, templates, and assets
- Optional Google Places enrichment for categories, status, Maps links, ratings, and photos
- A tiny committed `site.example/` pack that works as a demo

## Quick Start

Install dependencies:

```bash
bun install
uv sync
```

Optional local pre-commit hook setup:

```bash
uv tool install prek
prek install
prek run --all-files
```

This installs a `prek`-managed pre-commit hook that runs Biome checks on staged frontend files, `ruff` on staged Python files under `scripts/` and `tests/python/`, and Pyrefly on the typed pipeline helper modules under `scripts/`.

Keep editor- or agent-specific launch configs local. Files under `.claude/` are not part of the repo contract and should remain untracked.

Preview the committed example site pack:

```bash
FAVORITE_PLACES_SITE_DIR=site.example bun run build:data
FAVORITE_PLACES_SITE_DIR=site.example bun run dev
```

Then open the local URL printed by Astro.

The example pack uses two public Google Maps example lists, one public Wanderlog guide example, committed raw snapshots, manual overrides, tags, top picks, and template aside blocks. It does not need API keys to render.

## Create Your Site

Copy the example pack into the default `site/` location:

```bash
cp -R site.example site
```

Edit:

- `site/config.ts` for site name, nav, copy, labels, map provider, and display options
- `site/theme.css` for colors, fonts, spacing, and custom styling
- `site/list_sources.json` for your Google Maps or Wanderlog list sources
- `site/overrides/` for handwritten notes, tags, top picks, and ranking
- `site/content/templates/` for optional trusted HTML insertion points
- `site/public/` for logos, favicons, and site-owned assets

The homepage features up to three countries ranked by guide count. It includes default postcard art. To customize the illustrations, put your images in `site/public/` and set `home.featuredCountryImages` in `site/config.ts`, for example `{ "new-zealand": "/postcards/new-zealand.webp" }`. Use lowercase, hyphenated country names as keys. Set `home.featuredCountryExclusions` to an array of country names to keep them out of the featured cards. They remain available in the country dropdown and guide directory.

After `site/` exists, it is the default. You only need `FAVORITE_PLACES_SITE_DIR` when previewing `site.example`, using a private sibling site pack, or using a later `app/ + site/` layout.

## Add Sources

Each source in `site/list_sources.json` needs a stable `slug`.

- `url` sources infer `type: "google_list_url"` for supported Google Maps links, including `https://maps.app.goo.gl/...` shortlinks and `https://www.google.com/maps/...` share links.
- `url` sources also infer `type: "wanderlog_view_url"` for supported Wanderlog guide URLs like `https://wanderlog.com/view/...`.
- `path` sources infer `type: "google_export_csv"` and require `title`.
- `type` can still be included explicitly, but it must match the configured `url` or `path`.
- `title` is optional for Google Maps URL sources and acts as a fallback list title.
- `title` is optional for Wanderlog URL sources and acts as a fallback guide title.
- Google My Maps URLs such as `https://www.google.com/maps/d/...` are not supported yet.

```json
[
  {
    "slug": "tokyo-japan",
    "url": "https://maps.app.goo.gl/your-public-list"
  },
  {
    "slug": "hong-kong-wanderlog-example",
    "type": "wanderlog_view_url",
    "url": "https://wanderlog.com/view/your-guide/hong-kong-recommendations",
    "title": "Hong Kong Recommendations (Wanderlog example)"
  },
  {
    "slug": "taipei-taiwan",
    "path": "data/imports/taipei-taiwan.csv",
    "title": "Taipei, Taiwan"
  }
]
```

Supported sources:

- Public Google Maps saved-list URLs, including `https://maps.app.goo.gl/...` shortlinks
- Public Wanderlog guide URLs, including `https://wanderlog.com/view/...`
- Google Takeout saved-list CSV exports

Google My Maps URLs are not supported yet.

For Google Maps URL sources, raw snapshots preserve the list `owner` object, including `name`, `photo_url`, `photo_path`, `avatar_mode`, and `profile_id`, plus any `collaborators` the scraper can recover. Individual places can also carry an `added_by` author with `name` and `profile_id`. When the scraped owner is the effective published author, source refresh downloads a square local author image into `site/public/author-photos/` and stores its `photo_path`. Guide list overrides can optionally set, replace, or suppress the generated guide `author`; use `photo_path` to point at a site-owned image under `site/public/`, or set `avatar_mode` to `photo`, `initials`, or `icon`.

Guide list overrides can also set `"place_photo_mode": "remote_url"` to force a guide to skip local `site/public/place-photos/` assets and render cards from direct `photo_url` values instead. The default is `"local_cache"`.

Place-level `added_by` metadata is preserved in generated place data. Cards show it by default only when it differs from the guide author, so collaborator additions are visible without repeating the guide owner on every card. Override a place with `"added_by": {"name": "Name", "avatar_mode": "initials"}` to set it manually, or `"added_by": null` to suppress it for that place. Set `placeCard.showAttribution: false` in `site/config.ts` to hide all individual place attributions, or `placeCard.showGuideAuthorAttribution: true` to also show places added by the guide author.

### Publish several guides from one collection

Add one entry to `site/list_sources.json` for a public page with embedded JSON.

```json
{
  "type": "collection_url",
  "slug": "china",
  "country": "China",
  "url": "https://example.org/guides",
  "script_id": "china-recs"
}
```

The refresh browser reads the element with this ID in the page or one of its frames. The default ID is `collection`. Publish the following payload inside a script element with type `application/json`. Keep city keys and IDs stable when changing display names.

```json
{
  "cities": {
    "beijing": {
      "id": "city-1",
      "name": "Beijing",
      "places": [{
        "id": "place-1",
        "name_en": "Example Tea House",
        "name_zh": "示例茶馆",
        "address_zh": "北京",
        "description": "Try the oolong.",
        "categories": ["tea_house"],
        "lat": null,
        "lng": null,
        "amap_url": "https://ditu.amap.com/search?query=示例茶馆"
      }]
    }
  }
}
```

The publisher can also provide `cities` as an array. In that case, use a stable city `id` such as `beijing` and a permanent place `id`. The importer accepts `name_en`, `name_zh`, `address_en`, `address_zh`, `latitude` and `longitude`. A place can include an `evidence` array with a `source`, `award`, `year`, `detail` and HTTPS `source_url` for each listing. These links appear under Recognition on the card.

Each place may have an optional `enrichment` object. The card displays `opening_hours`, `reservations`, `pricing.average_spend`, `pricing.tasting_menu`, `rating`, `review_insights` and `editorial` with available sources and verification dates. Provider ratings stay separate from Google ratings. Use `collection_facts` in a place override to correct the text of an individual fact such as `opening_hours` or `tasting_menu`. Keep the source and date accurate when correcting the text.

A unique Amap POI ID opens its detail page. For missing or shared IDs, provide a search link in `amap_url`. Photo references link to the publisher page only. To display a photo you own or have permission to use, place it in `site/public/collection-photos/<guide-slug>/<place-id>.webp` using the publisher's place ID. This convention applies to collection cards. Existing saved entries retain their photo when matched.

Use WGS84 coordinates or leave both blank. Cards prefer `amap_url`, then `google_maps_url`, then a Google Maps search. The original Takeout-shaped rows with `Title`, `Note`, `URL`, `Latitude` and `Longitude` also work. Their IDs depend on the title until the publisher supplies permanent IDs.

The example creates `beijing-china`. A matching guide keeps its existing list, source link and saved entries. Supply an optional city-level `guide_url` for a separate public city page. Links back to the collection or its fragments are hidden.

Run `bun run sync:source -- china` to import or update the collection. Commit the snapshot in `site/data/raw/collections/` for offline builds. Scheduled source refreshes discover new cities and keep the previous snapshot if parsing fails or a city disappears. A targeted sync accepts city removals. Only publish data intended for inclusion in the repository.

## Build Your Data

Refresh configured sources and rebuild generated site data:

```bash
bun run sync:sources
```

Rebuild generated site data from existing raw snapshots:

```bash
bun run build:data
```

Run the site:

```bash
bun run dev
```

Verify before shipping:

```bash
bun run check
bun run build
```

## Optional Enrichment

The site works without enrichment, and normal builds never call Google. When you run an enrichment command, the pipeline first tries to scrape each place's Google Maps page from the saved-list URL. If that page scrape is blocked, limited, unmatched, or too sparse to trust, the pipeline can optionally fall back to the Google Places API.

Add a server/build-time Places key only if you want that API fallback:

```bash
GOOGLE_PLACES_API_KEY=...
```

Then run one of the enrichment commands:

```bash
bun run fill:gaps
bun run enrich:data
bun run refresh:enrichment
```

Generate LLM semantic descriptions from existing cached enrichment without rescraping or using the Places API:

```bash
bun run refresh:semantic-enrichment
bun run refresh:semantic-enrichment:force
bun run refresh:semantic-descriptions
bun run refresh:semantic-descriptions:force
```

Compare LLM model choices for semantic enrichment and scraper DOM repair with the eval harness documented in [`docs/llm-evals.md`](docs/llm-evals.md). The package aliases are `bun run eval:llm`, `bun run eval:llm:semantic`, and `bun run eval:llm:dom-repair`.

The behavior is configurable in a few places:

- `GOOGLE_PLACES_ENRICHMENT_STRATEGY` controls enrichment source selection. Use `scrape` for scraper-only, `api` for API-only, or `scrape_then_api` for scraper first with API fallback. The default is `scrape_then_api`.
- `GOOGLE_PLACES_API_KEY` enables API-based enrichment. It is required for `api` mode and for the fallback leg of `scrape_then_api`.
- `site/enrichment.json` controls site-owned scraper policy. `google_maps_places.llm_repair` defaults to `dom`, while `collect_reviews` and `collect_about` default to `false` so enrichment stays compact unless a site opts into those heavier panels.
- `GOOGLE_MAPS_PLACES_LLM_REPAIR`, `GOOGLE_MAPS_PLACES_COLLECT_REVIEWS`, and `GOOGLE_MAPS_PLACES_COLLECT_ABOUT` override the site enrichment config for automation or one-off refreshes.
- `GMAPS_SCRAPER_PROXY` routes Google Maps list and place-page scraping through a proxy.
- `FAVORITE_PLACES_GMAPS_SCRAPER_STATE_DIR` optionally overrides where scraper browser profiles and HTTP cookie jars are stored. Point multiple worktrees at the same absolute path when you want to reuse scraper session state across them.
- The command controls refresh scope: `fill:gaps` fills missing enrichment and photos, `enrich:data` fills missing or stale cache entries, `refresh:enrichment` refreshes every entry, `refresh:semantic-enrichment` updates cached semantic neighborhoods/tags from already cached evidence, and `refresh:semantic-descriptions` only updates cached semantic descriptions from already cached enrichment evidence.

### Optional Trust Signals

Trust signals are third-party mentions such as MICHELIN Guide, Tabelog Awards for Japan guides, Time Out, and blog mentions. Normal builds only read the local trust cache; they do not call search providers.

MICHELIN regions are fetched as full guide snapshots when a configured guide maps to a known region. Tokyo and Kyoto, Japan are built in; add more regions with `FAVORITE_PLACES_MICHELIN_REGION_URLS` as a JSON object keyed by `"country/city"`. Wikipedia is used as a supplemental Michelin-star history source where explicitly mapped, such as Taiwan; it is not treated as a Bib Gourmand source. MICHELIN and Tabelog signals are year-aware: explicit years are preserved when the source exposes them, and live MICHELIN region rows can fill missing current guide years from cached official restaurant detail pages.

Refresh trust signals with Brave Search:

```bash
BRAVE_SEARCH_API_KEY=... bun run refresh:trust
```

Allow the brittle Google Search HTML fallback only when you explicitly want it:

```bash
bun run refresh:trust:google-fallback
```

The default trust cache is outside the repo and shared across checkouts/repos for the current user:

```txt
~/.cache/favorite-places/trust-signals/trust.sqlite
```

Set `XDG_CACHE_HOME` to move that default root. Override it with `FAVORITE_PLACES_TRUST_STORE_URL` for a SQLAlchemy URL, including local SQLite file URLs.

Example `site/enrichment.json`:

```json
{
  "google_maps_places": {
    "llm_repair": "dom",
    "collect_reviews": false,
    "collect_about": false,
    "semantic_llm": false,
    "semantic_descriptions": false,
    "semantic_description_force_refresh": false,
    "price_display": {
      "currency_mode": "guide_local",
      "source_order": ["price_range", "admission_price", "room_price"],
      "max_numeric_by_source": {
        "admission_price": {
          "JPY": 5000,
          "TWD": 1000
        }
      }
    },
    "neighborhood_mappings": [
      {
        "city": "Taipei",
        "country": "Taiwan",
        "from": "Wanhua District",
        "to": "Wanhua",
        "when_address_contains": "Wanhua District"
      }
    ]
  }
}
```

When `semantic_llm` is enabled and LLM credentials are configured, the pipeline uses compact cache-only evidence from price range, review topics, review snippets, and About labels to infer neighborhood, type tags, and vibe tags. `semantic_descriptions` separately enables generated card descriptions. Descriptions are reused while the semantic description signature remains stable; the signature tracks major quality changes such as name/address/category changes, review topics appearing, About sections changing, price range, and coarse rating/review-count buckets. Set `semantic_description_force_refresh` when you intentionally want to regenerate descriptions even if the signature is unchanged. If the LLM is unavailable or errors, deterministic category, locality, and vibe rules still produce the guide data.

Set `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` to log uncached LLM calls to Langfuse. The optional `LANGFUSE_BASE_URL` selects a non-default Langfuse region or self-hosted instance. Langfuse logging covers scraper place repair and semantic enrichment/description generations; cache hits are not logged as model calls. Langfuse export uses short, async-friendly defaults (`LANGFUSE_TIMEOUT=2`, `LANGFUSE_FLUSH_AT=8`, and `LANGFUSE_FLUSH_INTERVAL=1.0`) so observability does not dominate long refresh jobs; override those SDK settings if needed. Scraper repair logs redact URLs and omit full request/response payloads by default; set `GMAPS_SCRAPER_LANGFUSE_FULL_CAPTURE=true` only when you explicitly want full scraper repair payload capture.

`price_display` controls the card-facing price label while keeping raw scraper fields in the enrichment cache. `source_order` chooses which scraper field to display first: `price_range`, `admission_price`, or `room_price`. Numeric `price_range` values are displayed conservatively for food/drink/shopping-style categories; attraction tickets and lodging quotes should come through the separate `admission_price` or `room_price` fields. `currency_mode` supports `raw`, `guide_local`, or `target`; `target` also requires `target_currency`, such as `USD`. Symbol-only values like `$$` keep the same tier and swap the symbol, while numeric prices use cached daily USD exchange rates from `api.fxratesapi.com` with jsDelivr currency-api fallback. If rates are unavailable, the raw price is used. `max_numeric_by_source` can hide implausibly large converted values by source field and display currency, which is useful when Google surfaces reseller bundles instead of a simple admission ticket.

`neighborhood_mappings` is an ordered site-level cleanup layer for local naming conventions. Each rule can scope by `city` and `country`, match a current `from` neighborhood, optionally require `when_address_contains` or `when_candidate`, and then emit `to`. Per-place `neighborhood` overrides still win over these mappings.

Manual overrides always win over machine-enriched fields.

Saved-list scraping requests English through HTTP headers and `hl=en&gl=us` on full Google Maps URLs. Short links keep their original URL so their redirect tokens remain intact. Google can still return saved place names and addresses in another language, even when the list page and preload endpoint request English; forcing another refresh may return the same text.

For a persistent English place name, add a `name` override to your site pack's `overrides/places/<guide-slug>.json`, keyed by the place's generated `id` (for example, `"gid:g-example": { "name": "English Place Name" }`). Rebuild with `bun run build:data`. This preserves the raw Google text and keeps the display name stable across future refreshes. Address/category display translations from enrichment remain separate from raw fields.

## Common Environment Variables

```bash
# Browser Google Maps display key.
GOOGLE_MAPS_JS_API_KEY=...

# Server/build-time key for API-based enrichment.
GOOGLE_PLACES_API_KEY=...

# Enrichment source strategy: scrape, api, or scrape_then_api.
GOOGLE_PLACES_ENRICHMENT_STRATEGY=scrape_then_api

# Scraper LLM repair policy: off, dom, or dom_then_translation.
GOOGLE_MAPS_PLACES_LLM_REPAIR=dom

# Optional LLM semantic tags/neighborhoods from enriched cache evidence.
GOOGLE_MAPS_PLACES_SEMANTIC_LLM=false

# Optional LLM-generated card descriptions from enriched cache evidence.
GOOGLE_MAPS_PLACES_SEMANTIC_DESCRIPTIONS=false

# Force LLM-generated card description regeneration.
GOOGLE_MAPS_PLACES_SEMANTIC_DESCRIPTION_FORCE_REFRESH=false

# Optional LLM observability for uncached generations.
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
LANGFUSE_BASE_URL=https://cloud.langfuse.com
LANGFUSE_TIMEOUT=2
LANGFUSE_FLUSH_AT=8
LANGFUSE_FLUSH_INTERVAL=1.0
GMAPS_SCRAPER_LANGFUSE_FULL_CAPTURE=false

# Optional proxy for Google Maps list and place-page scraping.
GMAPS_SCRAPER_PROXY=...

# Optional shared scraper state root for browser profiles and curl cookies.
FAVORITE_PLACES_GMAPS_SCRAPER_STATE_DIR=/absolute/path/to/.context/gmaps-scraper

# Optional trust-signal cache and search provider settings.
BRAVE_SEARCH_API_KEY=...
FAVORITE_PLACES_TRUST_STORE_URL=sqlite:////absolute/path/to/trust.sqlite
FAVORITE_PLACES_TRUST_GOOGLE_FALLBACK=false
FAVORITE_PLACES_MICHELIN_REGION_URLS='{"japan/kyoto":"https://guide.michelin.com/en/jp/kyoto-region/restaurants"}'

# Force Leaflet/OpenStreetMap rendering.
PUBLIC_MAP_PROVIDER=leaflet

# Hide place photos in the UI.
PUBLIC_PLACE_PHOTOS=off

# Point at a non-default site pack.
FAVORITE_PLACES_SITE_DIR=../site
```

To share scraper state across Git worktrees and the main checkout, a practical choice is:

```bash
FAVORITE_PLACES_GMAPS_SCRAPER_STATE_DIR="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.context/gmaps-scraper"
```

A fresh persistent profile does not automatically fix limited-view responses on its own. It gives the scraper a durable browser profile and a durable curl cookie jar, but you may still need to run a headed scrape once against that same path to establish consent or trust state.

Use a restricted browser key for `GOOGLE_MAPS_JS_API_KEY`. Do not expose `GOOGLE_PLACES_API_KEY` to the browser.

## Deploy

This is a static Astro site, so it can deploy to Cloudflare Pages, GitHub Pages, or similar static hosts. An optional Cloudflare Pages Function powers place chat when enabled; static search works without it.

### Optional place chat

The chat bubble appears on the home page and each guide when enabled. On the home page, Cloudflare Clef Flash classifies the visitor's request against compact guide summaries, then ranks a bounded pool of up to 12 places per selected guide. The chat model receives at most six places per guide, 12 total. A guide page ranks up to 24 of its own places and sends at most 12 to chat. The model can select up to six results. Returned guide and place IDs are checked against the shortlist and rendered as cards with available photos, descriptions, ratings and prices. If classification fails, the Function uses the site's built-in search ranking. Chat remains limited to curated places. The UI and endpoint are off by default.

To enable chat on Cloudflare Pages, add a Workers AI binding named `AI`, set `PUBLIC_CHAT_ENABLED=true` at build time, and set `CHAT_ENABLED=true` for the Pages Function. Keep encrypted keys in the Pages dashboard. The default model is `@cf/zai-org/glm-4.7-flash`; change it with `CHAT_MODEL`. The Function returns a 503 when the binding is missing or inference fails, and the existing search remains available. Preview the Function with Wrangler Pages dev and an `AI` binding; Astro dev alone does not run Pages Functions. Requests to Workers AI during local testing use the Cloudflare account's allocation.

For another provider, set `CHAT_PROVIDER=openai-compatible`, `CHAT_MODEL`, `CHAT_API_BASE_URL`, and a server-only `CHAT_API_KEY`. The home page uses built-in guide search instead of Clef Flash for that provider. Use a dedicated key with a provider-side budget before making this public. Request size, message history, candidate count, and output length are bounded in code; they do not provide a spending cap. Cloudflare's Workers Free plan stops Workers AI calls at its daily free allocation. A paid plan or another provider requires its own budget controls. Do not put provider keys in `PUBLIC_` variables.

External place discovery is outside this prototype. If added, it should run only after a deliberate user action, with a separate provider adapter, a fixed result limit, caching, and a hard quota or prepaid budget. Keep discovered places labeled separately from curated guide places and avoid adding them to the source index automatically.

Guide chat can propose search terms, supported tags and a rating threshold through an explicit **Apply filters** action. The Function checks the proposal against saved data; the guide validates it again before updating its existing controls. Filters are applied only on click and can be undone. Follow-ups resolve the current search intent before retrieval, preserving unchanged preferences and replacing changed food types or locations. The browser carries a versioned search context and validated previous result IDs between turns.

Run the live chat evals against a chat-enabled deployment (this uses that deployment's AI allowance):

```bash
CHAT_EVAL_BASE_URL=https://your-preview.pages.dev bun run eval:chat --report .context/evals/chat.json
```

The fixtures in `tests/fixtures/chat-evals.json` cover food changes, retained food/area with a rating refinement, area changes, mood refinements, three-turn context, and city changes. The deployment needs the Taipei, Tokyo and Osaka guides for the complete suite. Use `--case replace-food-preserve-area` for one trajectory. The runner checks resolved intent, stale recommendations, geographic radius, excluded neighborhoods, rating filters and guide selection; failed assertions exit nonzero. Frontend unit tests verify the assertions without inference. These are regression checks for specific behaviors, not a comprehensive quality score.

For Cloudflare Pages, use the custom build path documented in [Architecture](docs/ARCHITECTURE.md#cloudflare-pages). Do not rely on Cloudflare's automatic Python dependency detection for this repo.

## More Docs

- [Architecture](docs/ARCHITECTURE.md): site-pack contract, Cloudflare Pages, refresh automation, data model, and enrichment internals
- [Design System](docs/design-system.md): current visual system notes

### Mobile Home Screen installation

The homepage and city guides show phone and tablet visitors an **Add to Home Screen** invitation. Android uses the browser’s install prompt when available. iPhone and iPad visitors get Safari instructions. Dismissing the invitation hides it across guides for 30 days. The installed app opens the guide homepage and needs a connection to load guides.

A site pack can supply its Home Screen artwork at `public/icons/saved-guides-{180,192,512}.png` inside the pack. The 180 px tile appears in the callout and on iOS. Keep the foreground of the 192 and 512 px Android tiles inside the central maskable safe circle. Set `appShortName` and `appThemeColor` in the pack’s `config.ts` to match its branding.

### Editorial research on the refresh runner

Editorial web research is optional. With the default settings, refreshes and builds use existing editorial references without starting a CLI. To enable research on a self-hosted runner, set the following GitHub Actions repository variables. The same harness and command environment variables work locally with `scripts/refresh_profiles.py balanced --editorial-limit 1`.

| Variable | Values and behavior |
| --- | --- |
| `EDITORIAL_RESEARCH_HARNESS` | `off` (default), `codex`, `claude`, or `custom`. The built-in adapters use the runner account’s authenticated CLI and web search tools. |
| `EDITORIAL_RESEARCH_COMMAND` | Optional JSON argument array for a built-in harness, required for `custom`. For example, `["/opt/tools/claude", "--model", "sonnet"]` or `["/opt/guide-tools/research", "--profile", "travel"]`. Commands run directly without a shell. |
| `EDITORIAL_RESEARCH_LIMIT` | Maximum places per workflow run (default 6). Set to 0 to pause new lookups while continuing to display cached references. |

A custom executable reads one JSON object from stdin for each place. It gets `version` (1), `target` (name, address, city, country, category), `prompt`, `publishers` (domain-to-name map) and `response_schema`. It writes a single JSON object to stdout and exits zero on success. Return `{"sources":[]}` when there is no suitable coverage. Each candidate has `url`, `detail` (one short, paraphrased observation) and `evidence` (a verbatim supporting passage). The process runs in a temporary directory with the runner’s home and PATH, a two-minute timeout and no GitHub token in its environment. Configure authentication through the runner account or wrapper.

The pipeline checks the publisher, city, venue name and supporting passage against the linked article before displaying up to two attributed details. It reads existing snapshots before the longer scraper stages, prioritizes fresh places over revisits and respects guide selection. Successful lookups are eligible for renewal after 90 days. Empty lookups are eligible after 14 days. Ordinary builds read the committed per-guide files in `site/data/cache/editorial/`.
