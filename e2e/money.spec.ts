import { randomBytes, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

interface Payload {
  accounts: Array<{ id: string; role: string; balance: number }>;
  recurringItems: Array<{ id: string; title: string; next_due_date: string | null; provisioned_so_far: number }>;
  commitments: Array<{ id: string; title: string; remaining_balance: number }>;
  savingsGoals: Array<{ id: string; current_amount: number }>;
  transactions: Array<{ id: string; title: string; amount: number; notes: string }>;
  lastActionMeta?: Record<string, unknown>;
}

const ORIGIN = "http://localhost:3000";
const MONTH = "2026-12";

/** A new user whose main account holds 1000 euros. */
async function openBudget(request: APIRequestContext) {
  const send = async (method: string, path: string, data?: object, key = randomUUID()) => {
    const response = await request.fetch(path, {
      method,
      headers: {
        origin: ORIGIN,
        "idempotency-key": key,
        "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}`,
      },
      data,
    });
    return { status: response.status(), body: (await response.json()) as Payload };
  };
  const user = await send("POST", "/api/auth", {
    action: "register",
    email: `money-${randomBytes(6).toString("hex")}@example.com`,
    display_name: "Test",
    password: `Aa1${randomBytes(9).toString("hex")}`,
  });
  const account = user.body.accounts.find((entry) => entry.role === "main")?.id ?? "";
  await send("PATCH", "/api/accounts", { id: account, balance: 1000 });
  const load = async () => (await send("GET", "/api/bootstrap")).body;
  const balance = async () =>
    Number((await load()).accounts.find((entry) => entry.id === account)?.balance);
  const addItem = async (title: string, amount: number, extra: object = {}) => {
    const created = await send("POST", "/api/recurring", {
      title, amount, kind: "fixed_bill", frequency: "monthly", account_id: account, ...extra,
    });
    return created.body.recurringItems.find((item) => item.title === title)?.id ?? "";
  };
  const tick = (id: string, paid?: boolean) =>
    send("PATCH", "/api/recurring", {
      id, action: "toggle_month_paid", year_month: MONTH, sync_balance: true, paid,
    });
  const importLines = (items: object[], update_balance = true) =>
    send("POST", "/api/transactions", { bulk: true, account_id: account, update_balance, items });
  return { account, send, load, balance, addItem, tick, importLines };
}

const line = (title: string, amount: number, day = "10") => ({
  title, amount, kind: "expense", occurred_on: `${MONTH}-${day}`,
});

test("two bills of the same amount are both paid, and both can be undone", async ({ request }) => {
  const budget = await openBudget(request);
  const first = await budget.addItem("Charges", 120);
  const second = await budget.addItem("Pension", 120);
  await budget.tick(first);
  await budget.tick(second);
  expect(await budget.balance()).toBe(760);
  await budget.tick(first);
  expect(await budget.balance()).toBe(880);
  await budget.tick(second);
  expect(await budget.balance()).toBe(1000);
});

test("an imported payment settles one bill only, and survives unticking", async ({ request }) => {
  const budget = await openBudget(request);
  const first = await budget.addItem("Charges", 120);
  const second = await budget.addItem("Pension", 120);
  await budget.importLines([line("VIREMENT SYNDIC", 120)]);
  expect((await budget.tick(first)).body.lastActionMeta?.alreadyInTransactions).toBe(true);
  expect(await budget.balance()).toBe(880);
  await budget.tick(second);
  expect(await budget.balance()).toBe(760);
  await budget.tick(first);
  expect(await budget.balance()).toBe(760);
  expect((await budget.load()).transactions.map((tx) => tx.title)).toContain("VIREMENT SYNDIC");
});

test("a bill whose amount changed is refunded for what was paid", async ({ request }) => {
  const budget = await openBudget(request);
  const bill = await budget.addItem("Internet", 50);
  await budget.tick(bill);
  await budget.send("PATCH", "/api/recurring", { id: bill, amount: 60 });
  await budget.tick(bill);
  expect(await budget.balance()).toBe(1000);
});

test("a double tap pays a bill, a provision or an instalment once", async ({ request }) => {
  const budget = await openBudget(request);
  const bill = await budget.addItem("Loyer", 100);
  await Promise.all([budget.tick(bill, true), budget.tick(bill, true)]);
  expect(await budget.balance()).toBe(900);

  const due = "2027-07-03";
  const provision = await budget.addItem("Taxe", 300, {
    kind: "smoothed_provision", frequency: "annual", provisioned_so_far: 125, next_due_date: due,
  });
  const pay = () =>
    budget.send("PATCH", "/api/recurring", { id: provision, action: "mark_paid", expected_due_date: due });
  const answers = await Promise.all([pay(), pay()]);
  expect(await budget.balance()).toBe(600);
  const meta = answers.map((answer) => answer.body.lastActionMeta).find(Boolean);
  const undo = () =>
    budget.send("PATCH", "/api/recurring", {
      id: provision, action: "undo_mark_paid", restore_provisioned: 125, restore_due_date: due,
      undo_transaction_id: meta?.createdTransactionId,
    });
  await Promise.all([undo(), undo()]);
  expect(await budget.balance()).toBe(900);

  const plan = await budget.send("POST", "/api/commitments", {
    title: "Plan", creditor: "SPF", commitment_type: "tax_plan", total_initial: 600,
    remaining_balance: 600, account_id: budget.account,
    phases: [{ label: "Phase 1", monthly_amount: 100, months_count: 6 }],
  });
  const { id } = plan.body.commitments[0];
  const payPlan = () =>
    budget.send("PATCH", "/api/commitments", { id, action: "pay_installment", expected_remaining_balance: 600 });
  const paid = (await Promise.all([payPlan(), payPlan()])).map((a) => a.body.lastActionMeta).find(Boolean);
  expect(await budget.balance()).toBe(800);
  const undoPlan = () =>
    budget.send("PATCH", "/api/commitments", {
      id, action: "unpay_installment", undo_transaction_id: paid?.createdTransactionId,
    });
  await Promise.all([undoPlan(), undoPlan()]);
  expect(await budget.balance()).toBe(900);
  expect(Number((await budget.load()).commitments[0].remaining_balance)).toBe(600);
});

test("the same request sent again is saved once", async ({ request }) => {
  const budget = await openBudget(request);
  const spend = { title: "Courses", amount: 10, kind: "expense", account_id: budget.account };
  const key = randomUUID();
  await Promise.all([1, 2].map(() => budget.send("POST", "/api/transactions", spend, key)));
  expect((await budget.send("POST", "/api/transactions", spend, key)).status).toBe(200);
  expect(await budget.balance()).toBe(990);
  // Two real purchases have two ids, even when they look the same.
  await budget.send("POST", "/api/transactions", spend);
  expect(await budget.balance()).toBe(980);

  const goals = await budget.send("POST", "/api/goals", { title: "Vélo", target_amount: 500 });
  const { id } = goals.body.savingsGoals[0];
  const goalKey = randomUUID();
  const give = () => budget.send("PATCH", "/api/goals", { id, action: "contribute", delta: 25 }, goalKey);
  await give();
  await give();
  expect(Number((await budget.load()).savingsGoals[0].current_amount)).toBe(25);
});

test("a refused request can be sent again", async ({ request }) => {
  const budget = await openBudget(request);
  const key = randomUUID();
  const transfer = { title: "Virement", amount: 10, kind: "transfer", account_id: budget.account };
  expect((await budget.send("POST", "/api/transactions", transfer, key)).status).toBe(400);
  const spend = { ...transfer, kind: "expense" };
  expect((await budget.send("POST", "/api/transactions", spend, key)).status).toBe(200);
  expect(await budget.balance()).toBe(990);
});

test("lines imported without touching the balance never change it later", async ({ request }) => {
  const budget = await openBudget(request);
  const imported = await budget.importLines([line("Colruyt", 50)], false);
  const { id } = imported.body.transactions[0];
  await budget.send("PATCH", "/api/transactions", { id, amount: 80, notes: "corrigé" });
  expect(await budget.balance()).toBe(1000);
  await budget.send("DELETE", `/api/transactions?id=${id}`);
  expect(await budget.balance()).toBe(1000);
});

test("identical purchases of the same day are kept, and a second import adds nothing", async ({ request }) => {
  const budget = await openBudget(request);
  const statement = [line("Café", 2.5, "11"), line("Café", 2.5, "11"), line("<Snack>", 5, "11")];
  await budget.importLines(statement);
  expect(await budget.balance()).toBe(990);
  const again = await budget.importLines(statement);
  expect(again.body.lastActionMeta).toMatchObject({ importedCount: 0, skippedDuplicates: 3 });
  expect(await budget.balance()).toBe(990);
});

test("deleting twice at once refunds once", async ({ request }) => {
  const budget = await openBudget(request);
  const spend = { title: "Resto", amount: 40, kind: "expense", account_id: budget.account };
  const { id } = (await budget.send("POST", "/api/transactions", spend)).body.transactions[0];
  await Promise.all([1, 2].map(() => budget.send("DELETE", `/api/transactions?id=${id}`)));
  expect(await budget.balance()).toBe(1000);
});
