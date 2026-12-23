import { randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { Pool } from "pg";

interface Payload {
  accounts: Array<{ id: string; role: string; balance: number }>;
  recurringItems: Array<{ id: string; title: string; provisioned_so_far: number }>;
  transactions: Array<{ id: string }>;
}

const headers = { origin: "http://localhost:3000" };
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
test.afterAll(() => pool.end());

/** Makes a transfer look validated this many hours ago. */
const ageTransfer = (id: string, hours: number) =>
  pool.query("UPDATE transactions SET created_at = NOW() - make_interval(hours => $2) WHERE id = $1", [
    id,
    hours,
  ]);

async function openBudget(request: APIRequestContext) {
  const send = async (method: string, path: string, data?: object) => {
    const response = await request.fetch(path, {
      method,
      headers: { ...headers, "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}` },
      data,
    });
    return { status: response.status(), body: (await response.json()) as Payload };
  };
  const { body } = await send("POST", "/api/auth", {
    action: "register",
    email: `undo-${randomBytes(6).toString("hex")}@example.com`,
    display_name: "Test",
    password: `Aa1${randomBytes(9).toString("hex")}`,
  });
  const idOf = (role: string) => body.accounts.find((entry) => entry.role === role)?.id ?? "";
  const [main, savings, daily] = [idOf("main"), idOf("savings"), idOf("daily")];
  await send("PATCH", "/api/accounts", { id: main, balance: 1000 });
  await send("POST", "/api/recurring", {
    title: "Taxe", amount: 120, kind: "smoothed_provision", frequency: "annual", account_id: main,
  });
  const transfer = async (title: string, to: string, isProvision: boolean) => {
    const saved = await send("POST", "/api/transactions", {
      title, amount: 100, kind: "transfer", account_id: main, to_account_id: to,
      category: isProvision ? "Provisions & Épargne" : "Vie courante",
      is_provision_transfer: isProvision, fund_all_provisions: isProvision,
    });
    return saved.body.transactions[0].id;
  };
  const state = async () => {
    const now = (await send("GET", "/api/bootstrap")).body;
    return {
      main: Number(now.accounts.find((entry) => entry.id === main)?.balance),
      gauge: Number(now.recurringItems.find((item) => item.title === "Taxe")?.provisioned_so_far),
    };
  };
  return { send, transfer, state, savings, daily };
}

test("the server undoes a transfer for 24 hours, then only the history can", async ({ request }) => {
  const budget = await openBudget(request);
  const before = await budget.state();
  const recent = await budget.transfer("Virement provisions", budget.savings, true);
  await ageTransfer(recent, 23);
  expect((await budget.send("DELETE", `/api/transactions?id=${recent}&undo=1&unfund=1`)).status).toBe(200);
  expect(await budget.state()).toEqual(before);

  const old = await budget.transfer("Virement provisions", budget.savings, true);
  await ageTransfer(old, 25);
  const saved = await budget.state();
  expect(saved.main).toBe(900);
  // The second address is the one sent by a page opened before this rule existed.
  for (const query of ["undo=1", "unfund=1"]) {
    expect((await budget.send("DELETE", `/api/transactions?id=${old}&${query}`)).status).toBe(409);
  }
  expect(await budget.state()).toEqual(saved);

  expect((await budget.send("DELETE", `/api/transactions?id=${old}`)).status).toBe(200);
  expect(await budget.state()).toEqual(before);
});

test("the buttons disappear after 24 hours and the confirmations stay", async ({ page }) => {
  const budget = await openBudget(page.request);
  const ids = [
    await budget.transfer("Virement provisions", budget.savings, true),
    await budget.transfer("Virement vie courante (Quotidien)", budget.daily, false),
  ];
  const undo = page.getByRole("button", { name: "Annuler", exact: true });
  const confirmations = [page.getByText(/Virement enregistré/), page.getByText(/Transféré vers/)];
  await page.goto("/");
  for (const text of confirmations) await expect(text).toBeVisible();
  await expect(undo).toHaveCount(2);

  const bills = page.getByText(/^Provisions \S+ \d{4} validées/);
  await page.goto("/#factures");
  await page.reload();
  await expect(bills).toBeVisible();
  await expect(undo).toHaveCount(1);

  for (const id of ids) await ageTransfer(id, 25);
  await page.goto("/#accueil");
  await page.reload();
  for (const text of confirmations) await expect(text).toBeVisible();
  await expect(undo).toHaveCount(0);

  await page.goto("/#factures");
  await page.reload();
  await expect(bills).toBeVisible();
  await expect(undo).toHaveCount(0);
});
