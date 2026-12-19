import { expect, test } from "@playwright/test";

const visibleCards = "[data-place-card]:not([hidden])";
const pins = ".leaflet-marker-icon.guide-map-marker";

for (const mobile of [false, true]) {
  test.describe(mobile ? "touch guide" : "desktop guide", () => {
    if (mobile) {
      test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
    }

    test("shows matching vibes on the map and restores the filtered guide", async ({ page }) => {
      await page.addInitScript(() =>
        localStorage.setItem("favoritePlacesMapCollapsedMobile", "false"),
      );
      await page.goto("/guides/taipei-taiwan/?q=museum&type=history-museum");
      const results = page.locator("[data-vibe-count]");
      const cards = page.locator(visibleCards);
      const sort = page.locator("[data-sort-select]");
      const source = page.getByRole("button", {
        name: "Same vibe as National Palace Museum",
        exact: true,
      });
      await expect(cards).toHaveCount(1);
      await expect(page.locator(pins)).toHaveCount(1);
      await sort.selectOption("name");

      const category = page.locator(
        '[data-place-card][data-name="national palace museum"] .meta-copy',
      );
      await expect(source).toHaveCSS("opacity", "0");
      if (mobile) await category.tap();
      else await category.hover();
      await expect(source).toHaveCSS("opacity", "1");

      const [actionBounds, categoryBounds] = await Promise.all([
        source.boundingBox(),
        category.boundingBox(),
      ]);
      expect(actionBounds).not.toBeNull();
      expect(categoryBounds).not.toBeNull();
      if (actionBounds && categoryBounds) {
        expect(actionBounds.x).toBeGreaterThan(categoryBounds.x);
        expect(actionBounds.y).toBeLessThan(categoryBounds.y + categoryBounds.height);
      }

      if (mobile) await source.tap();
      else await source.press("Enter");
      const heading = page.getByRole("heading", { name: "More places with this vibe" });
      await expect(heading).toBeFocused();
      await expect(sort).toBeHidden();
      await expect(cards).toHaveCount(2);
      await expect(cards.first()).toContainText("National Palace Museum");
      await expect(cards.nth(1)).toContainText("Museum of Contemporary Art Taipei");
      await expect(cards.nth(1).locator("[data-vibe-match]")).toHaveText(
        /rainy day.*solo friendly/,
      );
      await expect(results).toHaveText("1 alternative");
      await expect(page.locator(pins)).toHaveCount(2);

      const label = cards.first().getByText("Starting place", { exact: true });
      await expect(label).toBeVisible();
      await expect(cards.nth(1).getByText("Starting place", { exact: true })).toBeHidden();
      const backs = page.getByRole("button", { name: "Back to guide results" });
      await expect(backs).toHaveCount(mobile ? 2 : 1);
      const back = backs.last();
      if (mobile) await back.tap();
      else await back.click();
      await expect(heading).toBeHidden();
      await expect(source).toBeFocused();
      await expect(page.locator("[data-search-input]")).toHaveValue("museum");
      await expect(page.locator('[data-type="history-museum"]')).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(sort).toHaveValue("name");
      await expect(cards).toHaveCount(1);
      await expect(page.locator(pins)).toHaveCount(1);
      await expect(page).toHaveURL(/q=museum&type=history-museum$/);

      await expect(label).toBeHidden();
      await expect(backs).toHaveCount(0);
      await page.goForward();
      await expect(heading).toBeVisible();
      await expect(cards).toHaveCount(2);
      await page.goBack();
      await expect(source).toBeFocused();
      await expect(cards).toHaveCount(1);
      await expect(page.locator(pins)).toHaveCount(1);
      await source.click();
      await page.locator("[data-search-input]").fill("palace");
      await expect(page).toHaveURL(/q=palace&type=history-museum$/);
      await expect.poll(() => page.evaluate(() => history.state?.guideVibe)).toBeUndefined();
      await expect(heading).toBeHidden();
      await expect(cards).toHaveCount(1);
    });
  });
}

test("leaving Same vibe consumes only its own history entry", async ({ page }) => {
  await page.goto("/");
  await page.goto("/guides/taipei-taiwan/");
  const source = page.getByRole("button", { name: "Same vibe as National Palace Museum" });
  const heading = page.getByRole("heading", { name: "More places with this vibe" });
  for (const exit of ["browser", "filter"]) {
    await source.focus();
    await source.press("Enter");
    await expect(heading).toBeVisible();
    if (exit === "browser") {
      await page.goBack();
      await expect(source).toBeFocused();
    } else {
      await page.locator("[data-search-input]").fill("zoo");
      await expect(page).toHaveURL(/q=zoo/);
    }
    await expect(heading).toBeHidden();
  }
  await page.goBack();
  await expect(page).toHaveURL("/");
});

test("every guide card hashtag is an exact filter with a consistent cursor and toggle state", async ({
  page,
}) => {
  await page.goto("/guides/tokyo-japan/");
  const cards = page.locator(visibleCards);
  const sushi = page.locator("[data-place-card]").filter({ hasText: "Higashiazabu Amamoto" });
  const typeTag = sushi.getByRole("button", { name: "#sushi-restaurant" });
  await expect(typeTag).toBeVisible();
  await expect(page.locator(".place-card-tags > span.tag-pill")).toHaveCount(0);
  await expect(typeTag.locator("span")).toHaveCSS("cursor", "pointer");

  await typeTag.click();
  const chip = page.locator('[data-remove-tag="sushi-restaurant"]');
  await expect(chip).toBeFocused();
  await expect(cards).toHaveCount(2);
  await expect(page).toHaveURL(/tag=sushi-restaurant$/);

  await expect(typeTag).toHaveAttribute("aria-pressed", "true");
  await typeTag.click();
  await expect(chip).toHaveCount(0);
  await expect(typeTag).toHaveAttribute("aria-pressed", "false");
  await expect(cards).toHaveCount(16);
  await expect(typeTag).toBeVisible();

  const singleTag = await cards.evaluateAll((elements) => {
    const counts = new Map<string, number>();
    for (const card of elements) {
      const tags = JSON.parse(card.getAttribute("data-tags") || "[]");
      const vibes = JSON.parse(card.getAttribute("data-vibe-tags") || "[]");
      for (const key of new Set<string>([...tags, ...vibes])) {
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return elements
      .flatMap((card) => Array.from(card.querySelectorAll<HTMLElement>("[data-card-tag]")))
      .map((button) => button.dataset.cardTag)
      .find((tag) => tag && counts.get(tag) === 1);
  });
  expect(singleTag).toBeTruthy();
  const singleton = page.locator(`[data-card-tag="${singleTag}"]`).first();
  await singleton.press("Enter");
  await expect(cards).toHaveCount(1);
  await expect(singleton).toHaveAttribute("aria-pressed", "true");
  await page.locator(`[data-remove-tag="${singleTag}"]`).click();
  await expect(cards).toHaveCount(16);
});

test("a chat filter exits Same vibe and can be undone to the original guide filters", async ({
  page,
}) => {
  await page.goto("/guides/taipei-taiwan/?q=museum&type=history-museum");
  await page.getByRole("button", { name: "Show National Palace Museum on the guide map" }).focus();
  await page
    .getByRole("button", { name: "Same vibe as National Palace Museum", exact: true })
    .click();
  const heading = page.getByRole("heading", { name: "More places with this vibe" });
  await expect(heading).toBeVisible();

  await page.locator("[data-guide-root]").evaluate((root) => {
    root.dispatchEvent(
      new CustomEvent("guide:apply-filters", {
        detail: {
          action: {
            id: "guide.apply-filters",
            version: 1,
            guide_slug: "taipei-taiwan",
            filters: { query: "Taipei Zoo", tags: [], min_rating: 0 },
          },
        },
      }),
    );
  });

  await expect(heading).toBeHidden();
  await expect(page.locator(visibleCards)).toHaveCount(1);
  await expect(page.locator(visibleCards)).toContainText("Taipei Zoo");
  await page.locator(".guide-chat-filters").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(visibleCards)).toHaveCount(1);
  await expect(page.locator(visibleCards)).toContainText("National Palace Museum");
});

test("the card title remains a keyboard action for showing a place on the guide map", async ({
  page,
}) => {
  await page.goto("/guides/taipei-taiwan/");
  const title = page.getByRole("button", {
    name: "Show National Palace Museum on the guide map",
    exact: true,
  });
  await expect(title).toBeEnabled();
  await title.press("Space");
  await expect(
    page.locator('[data-place-card][data-name="national palace museum"]'),
  ).toHaveAttribute("data-map-active", "true");
  await expect(page.getByRole("heading", { name: "More places with this vibe" })).toBeHidden();
});
