import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { computeMonthlySummary } from "../src/lib/budget";
import { computeBudgetShares, computeFinancialHealth } from "../src/lib/financial-health";
import type { AppSettings, RecurringItem } from "../src/lib/types";

const ORIGIN = "http://localhost:3000";
const settings = { savings_target_mode: "smart", living_floor_amount: 600 } as AppSettings;
const item = (kind: RecurringItem["kind"], amount: number) =>
  ({ kind, amount, frequency: "monthly", active: true, provisioned_so_far: 0 }) as RecurringItem;

test("shares are parts of the income, even when the month is in deficit", () => {
  const shares = (income: number, bills: number) =>
    computeBudgetShares(
      computeMonthlySummary(settings, [], [item("income", income), item("fixed_bill", bills)], [])
    );
  expect(shares(2000, 1000)).toEqual([50, 40, 10]);
  expect(shares(2000, 3000)).toEqual([150, 0, 0]);
});

test("no health score is given without any income", () => {
  const health = (items: RecurringItem[]) =>
    computeFinancialHealth(computeMonthlySummary(settings, [], items, []), items);
  expect(health([]).score).toBeNull();
  expect(health([item("fixed_bill", 500)]).score).toBeNull();
  // 50 base + 18 bills + 15 savings + 10 provisions - 12 without any savings.
  expect(health([item("income", 2000), item("fixed_bill", 1000)]).score).toBe(81);
});

async function openAnalysis(page: Page) {
  const headers = { origin: ORIGIN, "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}` };
  const registered = await page.request.post("/api/auth", {
    headers,
    data: {
      action: "register",
      email: `analysis-${randomBytes(6).toString("hex")}@example.com`,
      display_name: "Test",
      password: `Aa1${randomBytes(9).toString("hex")}`,
    },
  });
  expect(registered.ok(), await registered.text()).toBe(true);
  const { accounts } = (await registered.json()) as { accounts: { id: string; role: string }[] };
  const occurred_on = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  const line = (title: string, amount: number, category: string) => ({
    title, amount, category, kind: "expense", occurred_on,
  });
  const imported = await page.request.post("/api/transactions", {
    headers,
    data: {
      bulk: true,
      account_id: accounts.find((account) => account.role === "main")?.id,
      update_balance: false,
      items: [
        line("Boutique", 60, "Shopping"),
        line("Magasin", 15, "Maison & Shopping"),
        line("Officine", 40, "Santé & Pharmacie"),
      ],
    },
  });
  expect(imported.ok(), await imported.text()).toBe(true);
  for (const category of ["Maison & Shopping", "Santé"]) {
    const saved = await page.request.post("/api/budgets", {
      headers, data: { category, monthly_limit: 100 },
    });
    expect(saved.ok(), await saved.text()).toBe(true);
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Compris" }).click();
  await page.getByRole("button", { name: "Analyse & Santé" }).click();
}

test("imported lines that leave the balance alone still count in the analysis", async ({ page }) => {
  await openAnalysis(page);
  // Envelopes follow the category under every name the import screen offers.
  await expect(page.getByText(/Il reste 25,00\s€ ce mois/)).toBeVisible();
  await expect(page.getByText(/Il reste 60,00\s€ ce mois/)).toBeVisible();
  await expect(page.getByText(/Cumul 115,00\s€/)).toBeVisible();
  // Without income, no score and no invented budget.
  await expect(page.getByText("Score à compléter")).toBeVisible();
  await expect(page.getByText("Pas de budget libre calculé :")).toBeVisible();
});
