import { expect, test } from "@playwright/test";
import { LANDING_FAQ_ITEMS, SITE_DESCRIPTION } from "../src/lib/seo";

const GUIDES = [
  "/vrai-disponible-budget",
  "/lissage-factures-annuelles",
  "/simulateur-reste-a-vivre",
  "/budget-spf-finances-tax-on-web",
];

test("closed FAQ answers are in the page, not only in the structured data", async ({ page }) => {
  await page.goto("/");
  for (const item of LANDING_FAQ_ITEMS) {
    await expect(page.locator("#faq").getByText(item.a, { exact: true })).toBeAttached();
  }
});

test("a visitor without JavaScript sees the whole landing page", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("#securite")).toBeVisible();
  const question = page.locator("#faq details").nth(1);
  await question.locator("summary").click();
  await expect(question.locator("p")).toBeVisible();
  await context.close();
});

for (const path of GUIDES) {
  test(`${path} is shared with its own title and address`, async ({ page }) => {
    await page.goto(path);
    const title = await page.title();
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", title);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      `https://ankora.be${path}`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  });
}

test("search results can show the home title and description in full", async ({ page }) => {
  await page.goto("/");
  expect((await page.title()).length).toBeLessThanOrEqual(65);
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  expect(description?.length).toBeLessThanOrEqual(160);
});

test("the former public address leads to ankora.be", async ({ request }) => {
  const response = await request.get("/vrai-disponible-budget", {
    headers: { host: "ankora-chi.vercel.app" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe("https://ankora.be/vrai-disponible-budget");
});

test("the keyboard stays inside the sign-up window and returns to its button", async ({ page }) => {
  await page.goto("/");
  const opener = page.getByRole("button", { name: "Créer mon compte gratuit" }).first();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Créer mon espace privé" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test("the simulator keeps the living floor and never shows a negative amount", async ({ page }) => {
  await page.goto("/");
  const simulator = page.locator("#simulateur");
  await expect(simulator.getByText(/^875\s€$/)).toBeVisible();
  await simulator.getByLabel("Tes factures du mois", { exact: true }).fill("1000");
  await expect(simulator.getByText(/^1\s?235\s€$/)).toBeVisible();
  await simulator.getByLabel("Tes rentrées du mois", { exact: true }).fill("");
  await expect(simulator.getByText("soit environ 0")).toBeVisible();
});

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
]) {
  test(`what Ankora is can be read without scrolling at ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const definition = page.getByTestId("definition");
    await expect(definition).toHaveText(SITE_DESCRIPTION);
    await expect(definition).toBeInViewport({ ratio: 1 });
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      SITE_DESCRIPTION,
    );
  });
}

test("the phone takes the bills away, then shows the app's own screen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const phone = page.getByTestId("phone");
  await expect(phone).toHaveClass(/is-playing/);
  await expect(phone.locator("[data-sum]")).toHaveText(/^1\s?210,00\s€$/, { timeout: 10_000 });
  await expect(phone).toHaveClass(/is-done/);
});

test("on a tall window the yearly bill waits until the visitor reaches it", async ({ page }) => {
  await page.setViewportSize({ width: 2550, height: 1300 });
  await page.goto("/");
  const chart = page.getByTestId("yearly-bill");
  const result = chart.getByText("45 € par mois");
  const moving = () => chart.evaluate((node) => node.getAnimations({ subtree: true }).length > 0);
  // The chart already shows at the bottom of the window: it must not play unseen.
  await expect(page.getByTestId("phone")).toHaveClass(/is-playing/);
  expect(await moving()).toBe(false);
  await expect(result).toHaveCSS("opacity", "1");

  for (let visit = 0; visit < 2; visit++) {
    await chart.evaluate((node) => node.scrollIntoView({ block: "center" }));
    await expect.poll(moving).toBe(true);
    await expect.poll(moving, { timeout: 10_000 }).toBe(false);
    await expect(result).toHaveCSS("opacity", "1");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(chart).not.toBeInViewport();
  }
});

test("with reduced motion nothing moves and nothing stays hidden", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByTestId("phone")).toHaveClass(/is-done/);
  await expect(page.locator('[data-reveal="waiting"]')).toHaveCount(0);
  const running = await page
    .locator("#bienvenue")
    .evaluate((node) => node.getAnimations({ subtree: true }).length);
  expect(running).toBe(0);
});

test("every section is shown once scrolled to", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-reveal="waiting"]').first()).toBeAttached();
  for (const block of await page.locator("[data-reveal]").all()) {
    await block.scrollIntoViewIfNeeded();
    await expect(block).not.toHaveAttribute("data-reveal", "waiting");
  }
});

for (const width of [320, 390, 768, 1280]) {
  test(`the landing page fits a ${width} px wide screen`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const overflowing = await page.evaluate(
      () =>
        [...document.querySelectorAll("#bienvenue *")].filter(
          (node) =>
            !node.closest("[data-decor]") &&
            node.getBoundingClientRect().right > window.innerWidth + 1,
        ).length,
    );
    expect(overflowing).toBe(0);
  });
}
