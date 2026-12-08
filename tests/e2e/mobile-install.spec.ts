import { expect, test } from "@playwright/test";

test("the iPhone install invitation gives instructions and remembers dismissal across guides", async ({
  browser,
}) => {
  const page = await browser.newPage({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const action = page.getByRole("button", { name: "Add to Home Screen", exact: true });
  const touchIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  await expect(action.locator("img")).toHaveAttribute("src", touchIcon!);
  await action.tap();
  await expect(action).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("[data-ios-steps] li")).toHaveCount(3);
  await expect(page.locator("[data-ios-steps]")).toBeVisible();
  await expect(page.locator("[data-android-steps]")).toBeHidden();
  await action.tap();
  await expect(page.locator("#install-steps")).toBeHidden();
  await page.getByRole("button", { name: "Dismiss install suggestion" }).tap();
  await page.goto("/guides/taipei-taiwan/");
  await expect(page.locator("[data-install-guide]")).toBeHidden();
  await page.close();
});

test("Android uses the native prompt when offered and hides after installation", async ({
  browser,
}) => {
  const page = await browser.newPage({
    userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/129 Mobile Safari/537.36",
  });
  await page.goto("/");
  await page.locator("[data-install-action]").waitFor();
  await page.evaluate(() => {
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => {
          document.body.dataset.nativeInstall = "true";
        },
        userChoice: Promise.resolve({ outcome: "accepted" }),
      }),
    );
  });
  await page.locator("[data-install-action]").click();
  await expect(page.locator("body")).toHaveAttribute("data-native-install", "true");
  await expect(page.locator("[data-install-guide]")).toBeHidden();
  await page.close();
});

test("desktop has a site-specific manifest and no mobile invitation", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-install-guide]")).toBeHidden();
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.name).toBe("Favorite Places Demo");
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok()).toBeTruthy();
});
