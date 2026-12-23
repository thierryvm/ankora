import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { classifyTransactionOrigin } from "../src/lib/budget";
import { planStatementImport } from "../src/lib/statement-import";
import type { Account, Transaction } from "../src/lib/types";

const ORIGIN = "http://localhost:3000";

test("a cash withdrawal is not a purchase, a purchase paid in cash is", () => {
  const context = {
    accounts: [{ id: "wallet", role: "cash" }, { id: "bank", role: "main" }] as Account[],
    recurringItems: [],
    commitments: [],
  };
  const origin = (title: string, category: string, account_id = "bank") =>
    classifyTransactionOrigin(
      { title, category, account_id, kind: "expense", notes: "" } as unknown as Transaction,
      context
    );
  expect(origin("Retrait d'espèces", "Vie courante")).toBe("cash_withdrawal");
  expect(origin("Retrait espèces", "Retrait espèces")).toBe("cash_withdrawal");
  expect(origin("Frais retrait distributeur", "Vie courante")).toBe("daily_expense");
  expect(origin("Marché", "Retrait espèces", "wallet")).toBe("daily_expense");
  expect(origin("Retraite sportive", "Loisirs")).toBe("daily_expense");
});

test("an imported withdrawal still goes to the cash wallet", () => {
  const item = (title: string) => ({
    title, amount: 50, kind: "expense" as const, occurred_on: "2026-12-10", category: "Vie courante",
  });
  const { planned } = planStatementImport(
    [item("Retrait Point CASH · Liège"), item("Frais retrait distributeur")],
    [],
    { accountId: "bank", hasCashAccount: true }
  );
  expect(planned.map((line) => line.kind)).toEqual(["transfer", "expense"]);
});

test("cash counts once, and envelopes follow personal categories", async ({ page }) => {
  const headers = { origin: ORIGIN, "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}` };
  const post = async (path: string, data: object) => {
    const response = await page.request.post(path, { headers, data });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()) as { accounts: { id: string; role: string }[] };
  };
  await post("/api/auth", {
    action: "register",
    email: `envelope-${randomBytes(6).toString("hex")}@example.com`,
    display_name: "Test",
    password: `Aa1${randomBytes(9).toString("hex")}`,
  });
  const { accounts } = await post("/api/accounts", {
    name: "Portefeuille", role: "cash", institution: "Espèces", balance: 0,
  });
  const idOf = (role: string) => accounts.find((account) => account.role === role)?.id;
  const occurred_on = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  const spend = (title: string, amount: number, category: string, role: string) =>
    post("/api/transactions", {
      title, amount, category, kind: "expense", account_id: idOf(role), occurred_on,
    });
  await spend("Retrait d'espèces", 100, "Vie courante", "main");
  await spend("Friterie", 30, "Snacks", "cash");

  await page.goto("/");
  await page.getByRole("button", { name: "Compris" }).click();
  await expect(page.getByText("Retrait d'espèces")).toBeVisible();
  await page.getByRole("button", { name: "Analyse & Santé" }).click();
  await expect(page.getByText(/Cumul 30,00\s€/)).toBeVisible();
  await expect(page.getByText(/^Espèces : 100,00\s€ retirés/)).toContainText(/70,00\s€ restent à noter/);

  const dialog = page.getByRole("dialog");
  const choose = async (from: string, to: string) => {
    await dialog.getByRole("button", { name: from }).click();
    await dialog.getByRole("button", { name: to }).click();
  };
  const limit = dialog.locator('input[inputmode="decimal"]');

  await page.getByRole("button", { name: "Enveloppe", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await choose("Maison & Shopping", "Snacks");
  await limit.fill("50");
  await dialog.getByRole("button", { name: "Enregistrer l'enveloppe" }).click();
  await expect(page.getByText(/Il reste 20,00\s€ ce mois/)).toBeVisible();

  await page.getByRole("button", { name: "Enveloppe", exact: true }).click();
  await choose("Maison & Shopping", "Snacks");
  await expect(dialog.getByRole("alert")).toContainText(/déjà une enveloppe Snacks à 50,00\s€/);
  await limit.fill("80");
  await dialog.getByRole("button", { name: "Remplacer l'enveloppe" }).click();
  await expect(page.getByText(/Il reste 50,00\s€ ce mois/)).toBeVisible();

  await page.getByRole("button", { name: "Modifier l'enveloppe Snacks" }).click();
  await choose("Snacks", "Courses");
  await expect(dialog.getByRole("alert")).toContainText("Choisis une autre catégorie");
  await expect(dialog.getByRole("button", { name: "Enregistrer l'enveloppe" })).toBeDisabled();
});
