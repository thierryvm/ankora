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

test("the logo shows the landing page without signing out, and leads back", async ({ page }) => {
  await openApp(page);
  await page.getByRole("link", { name: "Voir la page de présentation d'Ankora" }).tap();
  await expect(page).toHaveURL(/\/bienvenue$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ta banque montre le passé");
  await expect(page.getByRole("button", { name: "Se connecter" })).toHaveCount(0);

  await page.getByRole("link", { name: "Ouvrir mon application" }).tap();
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Factures", exact: true })).toBeVisible();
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

test("the Sunday summary appears in the bell, and only when it is wanted", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T10:00:00+01:00"));
  await openApp(page);
  const { accounts } = await (await page.request.get("/api/bootstrap")).json();
  const main = accounts.find((account: { role: string }) => account.role === "main");
  const headers = { origin: ORIGIN };
  await page.request.patch("/api/accounts", { headers, data: { id: main.id, balance: 500 } });
  const saved = await page.request.post("/api/transactions", {
    headers,
    data: {
      title: "Courses",
      amount: 40,
      kind: "expense",
      account_id: main.id,
      category: "Courses",
      occurred_on: "2026-12-26",
    },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  await page.reload();

  await page.getByRole("button", { name: /notification/i }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Ton bilan du dimanche")).toBeVisible();
  await expect(dialog.getByText(/dépensé 40,00\s€.*reste 460,00\s€/)).toBeVisible();
  await dialog.getByRole("switch", { name: /dimanche/ }).click();
  await expect(dialog.getByText("Ton bilan du dimanche")).toBeHidden();
});

test("a debt entered as a bill and as a commitment is pointed out", async ({ page }) => {
  await openApp(page);
  const headers = { origin: ORIGIN };
  const addBill = (title: string, amount: number) =>
    page.request.post("/api/recurring", {
      headers,
      data: { title, kind: "fixed_bill", amount, frequency: "monthly" },
    });
  const commitment = await page.request.post("/api/commitments", {
    headers,
    data: {
      title: "Impôts 2025",
      creditor: "SPF Finances",
      commitment_type: "tax_plan",
      total_initial: 600,
      remaining_balance: 600,
      phases: [{ label: "Mensualités", monthly_amount: 100, months_count: 6 }],
    },
  });
  expect(commitment.ok(), await commitment.text()).toBe(true);
  // Same amount for another purpose, then same debt with another amount: no warning.
  expect((await addBill("Internet", 100)).ok()).toBe(true);
  expect((await addBill("Impôt communal", 50)).ok()).toBe(true);
  await page.reload();
  const bell = page.getByRole("button", { name: /notification/i }).first();
  await bell.click();
  const warning = page.getByRole("dialog").getByText("Notée deux fois ? Impôts 2025");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(warning).toBeHidden();

  expect((await addBill("Mon impôt", 100)).ok()).toBe(true);
  await page.reload();
  await bell.click();
  await expect(warning).toBeVisible();
});
