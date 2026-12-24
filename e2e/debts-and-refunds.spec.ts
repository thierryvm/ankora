import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { computeMonthlySummary } from "../src/lib/budget";
import { computeFinancialHealth } from "../src/lib/financial-health";
import { computeLoanDebt } from "../src/lib/loan-debt";
import { isRefund } from "../src/lib/refunds";
import type { AppSettings, Commitment, RecurringItem } from "../src/lib/types";

const ORIGIN = "http://localhost:3000";
const bill = (fields: Partial<RecurringItem>) =>
  ({
    id: "loan", title: "Crédit moto", kind: "fixed_bill", amount: 100, frequency: "monthly",
    active: true, provisioned_so_far: 0, paid_months: [], ...fields,
  }) as RecurringItem;

test("what is left on a loan goes down with its ticks, never with time alone", () => {
  const left = (now: string, fields: Partial<RecurringItem> = {}) =>
    computeLoanDebt(
      { recurringItems: [bill({ loan_end_month: "2027-03", loan_followed_from: "2026-12", ...fields })], commitments: [] }, now
    ).remaining;
  expect(left("2026-12")).toBe(400);
  expect(left("2026-12", { paid_months: ["2026-11", "2026-12"] })).toBe(300);
  // December turns into January: only the tick makes the difference.
  expect(left("2027-01")).toBe(400);
  expect(left("2027-01", { paid_months: ["2026-12"] })).toBe(300);
  expect(left("2027-04", { paid_months: ["2026-12", "2027-01", "2027-02"] })).toBe(100);
  expect(left("2027-04", { paid_months: ["2026-12", "2027-01", "2027-02", "2027-03"] })).toBe(0);
  expect(left("2026-12", { active: false })).toBe(0);
});

test("a loan is never guessed nor counted twice", () => {
  const debt = (item: RecurringItem, commitments: Commitment[] = []) =>
    computeLoanDebt({ recurringItems: [item], commitments }, "2026-12");
  expect(debt(bill({}))).toEqual({ remaining: 0, undated: true });
  expect(debt(bill({ title: "Loyer" }))).toEqual({ remaining: 0, undated: false });
  const same = {
    title: "Moto", creditor: "Banque", status: "active", remaining_balance: 400,
    phases: [{ phase_order: 1, monthly_amount: 100, months_count: 4, months_paid: 0 }],
  } as Commitment;
  expect(debt(bill({ loan_end_month: "2027-03" }), [same]).remaining).toBe(0);
});

test("only money back on a purchase is a refund", () => {
  const items = [bill({}), bill({ id: "pay", kind: "income", title: "Remboursement mutuelle" })];
  const refund = (title: string, amount = 20, kind: "income" | "expense" = "income") =>
    isRefund({ title, amount, kind, category: "Revenus" }, items);
  expect(refund("Remboursement Decathlon")).toBe(true);
  expect(refund("AMAZON REFUND")).toBe(true);
  expect(refund("Salaire")).toBe(false);
  expect(refund("Remboursement impôts")).toBe(false);
  expect(refund("Remboursement prêt")).toBe(false);
  expect(refund("Remboursement mutuelle janvier")).toBe(false);
  // Someone paying back one of the bills: that bill is not daily spending.
  expect(refund("Remboursement Paul", 100)).toBe(false);
  expect(refund("Remboursement Decathlon", 20, "expense")).toBe(false);
});

test("the savings points and the savings text say the same thing", () => {
  const at = (percent: number) => {
    const settings = {
      savings_target_mode: "percent", savings_target_percent: percent, living_floor_amount: 0,
    } as AppSettings;
    const items = [bill({ kind: "income", amount: 2000 })];
    const health = computeFinancialHealth(computeMonthlySummary(settings, [], items, []), items);
    return {
      pts: health.breakdown.find((b) => b.label === "Épargne")?.pts,
      praised: health.strengths.some((s) => s.startsWith("Épargne libre équilibrée")),
    };
  };
  expect(at(4)).toEqual({ pts: 0, praised: false });
  expect(at(6)).toEqual({ pts: 8, praised: false });
  expect(at(8)).toEqual({ pts: 15, praised: true });
});

test("a dated loan is shown apart from the monthly margin and a refund lowers spending", async ({ page }) => {
  const headers = { origin: ORIGIN, "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}` };
  const post = async (path: string, data: object) => {
    const response = await page.request.post(path, { headers, data });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()) as {
      accounts: { id: string; role: string }[];
      recurringItems: { id: string; loan_end_month: string | null }[];
    };
  };
  const { accounts } = await post("/api/auth", {
    action: "register",
    email: `debts-${randomBytes(6).toString("hex")}@example.com`,
    display_name: "Test",
    password: `Aa1${randomBytes(9).toString("hex")}`,
  });
  const account_id = accounts.find((account) => account.role === "main")?.id;
  const occurred_on = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  const move = (title: string, amount: number, kind: string, category: string) =>
    post("/api/transactions", { title, amount, kind, category, account_id, occurred_on });
  await move("Decathlon", 80, "expense", "Maison & Shopping");
  await move("Remboursement Decathlon", 30, "income", "Revenus");
  await post("/api/budgets", { category: "Maison & Shopping", monthly_limit: 100 });
  const loan = { title: "Crédit moto", kind: "fixed_bill", amount: 100, frequency: "monthly" };
  await post("/api/recurring", loan);
  const invalid = await page.request.post("/api/recurring", {
    headers, data: { ...loan, loan_end_month: "2027-13" },
  });
  expect(invalid.status()).toBe(400);

  await page.goto("/");
  await page.getByRole("button", { name: "Compris" }).click();
  await page.getByRole("button", { name: "Analyse & Santé" }).click();
  await expect(page.getByText(/Cumul 50,00\s€/)).toBeVisible();
  await expect(page.getByText(/Il reste 50,00\s€ ce mois/)).toBeVisible();
  await expect(page.getByText(/Un crédit de tes factures n'a pas encore de date de fin/)).toBeVisible();
  await expect(page.getByText("Aucun restant dû d'engagement ou de crédit.")).toHaveCount(0);

  await page.getByRole("button", { name: "Factures" }).first().click();
  await page.getByRole("button", { name: "Modifier Crédit moto" }).click();
  const picker = page.getByRole("dialog").getByRole("group", { name: "Dernière mensualité du crédit" });
  const nextYear = String(new Date().getFullYear() + 1);
  await picker.getByRole("button", { name: "Pas un crédit" }).click();
  await picker.getByRole("button", { name: nextYear }).click();
  await picker.getByRole("button", { name: "Décembre" }).click();
  await picker.getByRole("button", { name: "Janvier" }).click();
  await page.getByRole("button", { name: "Enregistrer les modifications" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Accueil" }).first().click();
  await page.getByRole("button", { name: "Analyse & Santé" }).click();
  // From this month to January of next year, both included.
  const months = 13 - new Date().getMonth();
  const amount = new Intl.NumberFormat("fr-BE", { minimumFractionDigits: 2 }).format(months * 100);
  const left = `${amount.replace(/\s/g, "\\s").replace(".", "\\.")}\\s€`;
  const margin = page.getByRole("region", { name: "Ce qu'il te reste chaque mois" });
  // Only this month's payment counts here, never the whole debt.
  await expect(margin).toContainText(/Factures mensuelles−100,00\s€/);
  await expect(margin).not.toContainText(new RegExp(left));
  await expect(page.getByText("Patrimoine net réel")).toHaveCount(0);
  await expect(page.getByText(/n'a pas encore de date de fin/)).toHaveCount(0);
  // Without the commitments tab, the bills are where the loan can be seen.
  const openLoans = margin.getByRole("button", { name: /Voir tes crédits/ });
  await openLoans.click();
  await expect(page.locator("#section-factures-mensuelles")).toContainText(new RegExp(`Reste ${left}`));
  await post("/api/auth", {
    action: "update_profile", display_name: "Test",
    enabled_modules: { taxes: false, commitments: true, lissage: true, csvImport: true },
  });
  await page.reload();
  await page.getByRole("button", { name: "Accueil" }).first().click();
  await openLoans.click();
  const loans = page.getByRole("region", { name: "Crédits", exact: true });
  await expect(loans).toContainText(new RegExp(left));
  await expect(loans).toContainText(/fin janvier \d{4}/);
  await expect(loans).toContainText("déjà comptée dans tes factures");
  // The total of the commitments stays as it was.
  await expect(page.getByText("Total restant dû", { exact: true }).locator("..")).toContainText(/0,00\s€/);
  await loans.getByRole("button", { name: /dans Factures/ }).click();
  await expect(page.locator("#section-factures-mensuelles")).toContainText(new RegExp(`Reste ${left}`));
});

test("a debt paid on time is no warning, a month in deficit always is", () => {
  const settings = {
    savings_target_mode: "percent", savings_target_percent: 10, living_floor_amount: 0,
  } as AppSettings;
  const health = (income: number) => {
    const items = [
      bill({ id: "pay", kind: "income", amount: income }),
      bill({ loan_end_month: "2099-12" }),
    ];
    const data = { recurringItems: items, commitments: [] };
    return computeFinancialHealth(
      computeMonthlySummary(settings, [], items, []), items, computeLoanDebt(data)
    );
  };
  expect(health(2000).warnings.join()).not.toMatch(/crédit|engagement|déficit/i);
  expect(health(2000).strengths.join()).not.toContain("Aucun restant dû");
  expect(health(80).warnings[0]).toMatch(/^Mois en déficit : il manque 20,00\s€/);
});
