import { expect, test } from "@playwright/test";

const PUBLIC_PAGES = [
  "/",
  "/vrai-disponible-budget",
  "/lissage-factures-annuelles",
  "/budget-spf-finances-tax-on-web",
  "/confidentialite",
  "/mentions-legales",
];

for (const path of PUBLIC_PAGES) {
  test(`${path} renders on a small phone without error or sideways scroll`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width: 320, height: 640 });
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test("private data is refused without a session", async ({ request }) => {
  const response = await request.get("/api/bootstrap");
  expect(response.status()).toBe(401);
});

test("security headers are sent", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("the cookie notice never covers the button that creates an account", async ({ page }) => {
  await page.goto("/");
  const notice = page.getByRole("dialog", { name: "Information cookies et RGPD" });
  await expect(notice).toBeVisible();
  await page.getByRole("button", { name: /Créer un compte|Créer mon/ }).first().click();
  const form = page.getByRole("dialog").filter({ has: page.locator("form") });
  await form.locator("input[type=email]").fill("cookie@example.com");
  await form.locator("input[type=password]").fill("Exemple1234");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Créer mon espace privé" }).click({ trial: true, timeout: 5000 });
  await form.getByRole("button", { name: "Fermer" }).click();
  await expect(notice).toBeVisible();
});
