import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { classifyTransactionOrigin } from "../src/lib/budget";
import { getTrackedLoanStatus } from "../src/lib/tracked-loans";
import type { RecurringItem, Transaction } from "../src/lib/types";

const ORIGIN = "http://localhost:3000";
const loan = (fields: Partial<RecurringItem> = {}) =>
  ({
    id: "loan", title: "Crédit de Paul", kind: "fixed_bill", amount: 100, frequency: "monthly",
    active: true, paid_months: [], loan_end_month: "2027-03", loan_followed_from: "2026-12", tracked_only: true, ...fields,
  }) as RecurringItem;

test("a tracked loan goes down with its ticks and shows the months left out", () => {
  const status = (now: string, paid_months: string[]) =>
    getTrackedLoanStatus(loan({ paid_months }), now);
  expect(status("2026-12", [])).toEqual({ instalmentsLeft: 4, remaining: 400, missedMonths: [] });
  expect(status("2026-12", ["2026-12"]).remaining).toBe(300);
  // October was before the loan was entered: it is never asked for.
  expect(status("2027-02", ["2026-09", "2026-11", "2027-01"])).toEqual({
    instalmentsLeft: 3, remaining: 300, missedMonths: ["2026-12"],
  });
  // Past its end, a loan with a month left out is not over.
  expect(status("2027-06", ["2026-12", "2027-01", "2027-02"])).toEqual({
    instalmentsLeft: 1, remaining: 100, missedMonths: ["2027-03"],
  });
});

test("the debit of a tracked loan is not daily spending, nor its payback a refund", () => {
  const origin = (title: string, amount: number, kind = "expense", loans = [loan()]) =>
    classifyTransactionOrigin(
      { title, amount, kind, category: "Divers", notes: "" } as Transaction,
      { accounts: [], recurringItems: [], commitments: [], trackedLoans: loans }
    );
  expect(origin("Prêt banque", 100)).toBe("commitment");
  expect(origin("Supermarché", 100)).toBe("daily_expense");
  expect(origin("Prêt banque", 90)).toBe("daily_expense");
  expect(origin("Banque 123", 100.5, "expense", [loan({ amount: 100.5 })])).toBe("commitment");
  expect(origin("Remboursement Paul", 100, "income", [loan({ amount: 100.5 })])).toBe("income");
  expect(origin("Remboursement Paul", 20, "income")).toBe("refund");
});

test("a loan paid by someone else is ticked without touching any total", async ({ page }) => {
  const headers = { origin: ORIGIN, "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}` };
  type Payload = {
    accounts: { role: string; balance: number }[];
    recurringItems: RecurringItem[];
    trackedLoans: RecurringItem[];
    transactions: Transaction[];
  };
  const send = async (method: "post" | "patch", path: string, data: object) => {
    const response = await page.request[method](path, { headers, data });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()) as Payload;
  };
  await send("post", "/api/auth", {
    action: "register",
    email: `tracked-${randomBytes(6).toString("hex")}@example.com`,
    display_name: "Test",
    password: `Aa1${randomBytes(9).toString("hex")}`,
  });
  const undated = await page.request.post("/api/recurring", {
    headers,
    data: { title: "X", kind: "fixed_bill", amount: 100, frequency: "monthly", tracked_only: true },
  });
  expect(undated.status()).toBe(400);

  await page.goto("/");
  await page.getByRole("button", { name: "Passer l'assistant" }).click();
  await page.getByRole("button", { name: "Compris" }).click();
  await page.getByRole("button", { name: "Factures" }).first().click();
  await page.getByRole("button", { name: "Ajouter", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Ex. Loyer, Internet...").fill("Crédit de Paul");
  await dialog.locator('input[inputmode="decimal"]').first().fill("100");
  const picker = dialog.getByRole("group", { name: "Dernière mensualité du crédit" });
  await picker.getByRole("button", { name: "Pas un crédit" }).click();
  await picker.getByRole("button", { name: String(new Date().getFullYear() + 1) }).click();
  await picker.getByRole("checkbox").check();
  await dialog.locator('button[type="submit"]').click();
  await expect(dialog).toHaveCount(0);

  const section = page.getByRole("region", { name: "Crédits suivis" });
  const left = 24 - new Date().getMonth();
  await expect(section).toContainText(`${left} mensualités`);
  await expect(page.locator("#section-factures-mensuelles")).not.toContainText("Paul");
  await section.getByRole("checkbox").click();
  await expect(section.getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
  await expect(section).toContainText(`${left - 1} mensualités`);

  // Even when a client asks for the balance to follow, it stays where it was.
  const before = (await (await page.request.get("/api/bootstrap")).json()) as Payload;
  expect(before.recurringItems).toEqual([]);
  expect(before.trackedLoans[0].paid_months).toHaveLength(1);
  const after = await send("patch", "/api/recurring", {
    id: before.trackedLoans[0].id, action: "toggle_month_paid",
    year_month: "2026-01", paid: true, sync_balance: true,
  });
  expect(after.trackedLoans[0].paid_months).toContain("2026-01");
  expect(after.transactions).toEqual([]);
  expect(after.accounts).toEqual(before.accounts);

  await send("post", "/api/auth", {
    action: "update_profile", display_name: "Test",
    enabled_modules: { taxes: false, commitments: true, lissage: true, csvImport: true },
  });
  await page.reload();
  await page.getByRole("button", { name: "Accueil" }).first().click();
  await page.getByRole("button", { name: "Analyse & Santé" }).click();
  await expect(page.getByText("Aucun restant dû d'engagement ou de crédit.")).toBeVisible();
  // The same loan is shown beside the commitments, without a second tick to keep in step.
  await page.getByRole("button", { name: /Voir tes crédits/ }).click();
  const loans = page.getByRole("region", { name: "Crédits", exact: true });
  await expect(loans).toContainText("Crédit de Paul");
  await expect(loans).toContainText("hors de tes totaux");
  await expect(loans).toContainText(/: payé/);
  await expect(loans.getByRole("checkbox")).toHaveCount(0);
});
