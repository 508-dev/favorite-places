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

      const back = page.getByRole("button", { name: "Back to guide results" });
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

      await source.click();
      await page.locator("[data-search-input]").fill("palace");
      await expect(heading).toBeHidden();
      await expect(cards).toHaveCount(1);
    });
  });
}

test("card type tags use the guide filter and stay passive when only one card matches", async ({
  page,
}) => {
  await page.goto("/guides/tokyo-japan/");
  const cards = page.locator(visibleCards);
  const sushi = page.locator("[data-place-card]").filter({ hasText: "Higashiazabu Amamoto" });
  const typeTag = sushi.getByRole("button", { name: "#sushi-restaurant" });
  await expect(typeTag).toBeVisible();
  await expect(page.getByRole("button", { name: "#bakery", exact: true })).toHaveCount(0);

  await typeTag.click();
  const chip = page.locator('[data-remove-tag="sushi-restaurant"]');
  await expect(chip).toBeFocused();
  await expect(cards).toHaveCount(2);
  await expect(page).toHaveURL(/tag=sushi-restaurant$/);

  await chip.click();
  await expect(cards).toHaveCount(16);
  await expect(typeTag).toBeVisible();
});

test("a chat filter exits Same vibe and can be undone to the original guide filters", async ({
  page,
}) => {
  await page.goto("/guides/taipei-taiwan/?q=museum&type=history-museum");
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
