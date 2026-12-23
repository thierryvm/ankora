import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const ORIGIN = "http://localhost:3000";

test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

async function openApp(page: Page) {
  const response = await page.request.post("/api/auth", {
    headers: { origin: ORIGIN, "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}` },
    data: {
      action: "register",
      email: `mobile-${randomBytes(6).toString("hex")}@example.com`,
      display_name: "Test",
      password: `Aa1${randomBytes(9).toString("hex")}`,
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
  await page.goto("/");
  await page.getByRole("button", { name: "Passer l'assistant" }).click();
  await page.getByRole("button", { name: "Compris" }).click();
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
}

test("the page can be zoomed", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute(
    "content",
    /maximum-scale|user-scalable/
  );
});

test("the bottom bar works with a finger and with the keyboard", async ({ page }) => {
  await openApp(page);
  const dock = page.getByRole("navigation", { name: "Navigation principale" });
  const accounts = dock.getByRole("button", { name: "Comptes" });
  await accounts.tap();
  await expect(accounts).toHaveAttribute("aria-current", "page");

  const bills = dock.getByRole("button", { name: "Factures" });
  await bills.focus();
  await page.waitForTimeout(600);
  await page.keyboard.press("Enter");
  await expect(bills).toHaveAttribute("aria-current", "page");
});

test("an open window keeps the focus and gives it back", async ({ page }) => {
  await openApp(page);
  const add = page.getByRole("button", { name: "Nouvelle opération" });
  await add.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
});

test("the account buttons fit on a small phone", async ({ page }) => {
  await openApp(page);
  await page
    .getByRole("navigation", { name: "Navigation principale" })
    .getByRole("button", { name: "Comptes" })
    .tap();
  for (const name of ["Import CSV / PDF", "Nouveau compte"]) {
    const button = page.getByRole("button", { name });
    expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});
