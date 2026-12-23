import { expect, test } from "@playwright/test";
import { openApp, type Payload } from "./helpers";

const bill = (payload: Payload, title: string) =>
  payload.recurringItems.find((item) => item.title === title);
const createPlan = (send: Awaited<ReturnType<typeof openApp>>["send"], account_id: string) =>
  send("POST", "/api/commitments", {
    title: "Plan", creditor: "Test", commitment_type: "loan", total_initial: 600,
    remaining_balance: 600, account_id, renegotiable: true, notes: "",
    phases: [{ label: "Mois", monthly_amount: 100, months_count: 6, months_paid: 0, start_date: null, is_balloon_balance: false }],
  });
const balance = (payload: Payload, id: string) =>
  Number(payload.accounts.find((entry) => entry.id === id)?.balance);

test("bills of a month to come cannot be ticked in one go, those of a past month all are", async ({
  page,
}) => {
  const { send, main, read } = await openApp(page);
  for (const [title, due_day] of [["Loyer", 1], ["Internet", 31]] as const) {
    await send("POST", "/api/recurring", {
      title, due_day, kind: "fixed_bill", amount: 100, frequency: "monthly", account_id: main,
    });
  }
  await page.goto("/?visit=1#factures");
  const tickAll = page.getByRole("button", { name: "Pointer passées" });
  await page.getByRole("button", { name: "Mois suivant" }).click();
  await expect(tickAll).toBeDisabled();

  await page.getByRole("button", { name: "Mois précédent" }).click();
  await page.getByRole("button", { name: "Mois précédent" }).click();
  await tickAll.click();
  await expect.poll(async () => balance(await read(), main)).toBe(800);
  const after = await read();
  expect(bill(after, "Loyer")?.paid_months).toHaveLength(1);
  expect(bill(after, "Internet")?.paid_months).toHaveLength(1);
});

test("deleting an annual bill or a repayment plan asks first", async ({ page }) => {
  const { send, main, read } = await openApp(page);
  await send("POST", "/api/recurring", {
    title: "Taxe", kind: "smoothed_provision", amount: 120, frequency: "annual", account_id: main,
  });
  await createPlan(send, main);
  await send("POST", "/api/auth", {
    action: "update_profile",
    enabled_modules: { taxes: true, commitments: true, lissage: true, csvImport: true },
  });
  await page.goto("/?visit=2#factures");
  await page.getByRole("button", { name: "Supprimer cette taxe" }).click();
  await expect(page.getByRole("button", { name: "Confirmer : Supprimer cette taxe" })).toBeVisible();

  await page.goto("/?visit=3#impots");
  await page.getByRole("button", { name: "Supprimer l'engagement" }).click();
  await expect(page.getByRole("button", { name: "Confirmer : Supprimer l'engagement" })).toBeVisible();
  const kept = await read();
  expect(kept.commitments).toHaveLength(1);
  expect(bill(kept, "Taxe")).toBeDefined();
});

test("an amount that cannot be read is explained, and a refused save keeps the form open", async ({
  page,
}) => {
  await openApp(page);
  await page.goto("/?visit=4#comptes");
  await page.getByRole("button", { name: "Modifier ce compte" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Modifier le compte" });
  const amount = sheet.locator("input[inputmode=decimal]").first();
  await amount.fill("12a");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  expect(await amount.evaluate((input: HTMLInputElement) => input.validationMessage)).toContain(
    "Montant non reconnu"
  );

  await page.route("**/api/accounts", (route) =>
    route.fulfill({ status: 500, json: { error: "Panne simulée" } })
  );
  await amount.fill("1.250,50");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Panne simulée")).toBeVisible();
  await expect(amount).toHaveValue("1.250,50");
});

test("back on an expense, the daily account is chosen again", async ({ page }) => {
  const { read } = await openApp(page);
  await page.getByRole("button", { name: "Nouvelle opération" }).click();
  const sheet = page.getByRole("dialog", { name: "Nouvelle opération" });
  await sheet.getByRole("button", { name: "Rentrée", exact: true }).click();
  await sheet.getByRole("button", { name: "Dépense", exact: true }).click();
  await sheet.getByPlaceholder("0,00").fill("10");
  await sheet.getByRole("button", { name: /^Enregistrer/ }).click();
  await expect(sheet).toHaveCount(0);
  const after = await read();
  const daily = after.accounts.find((entry) => entry.role === "daily");
  expect(after.transactions[0].account_id).toBe(daily?.id);
});

test("undoing a repatriation from the message at the bottom refills its gauge", async ({ page }) => {
  const { send, main, read } = await openApp(page);
  const soon = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  await send("POST", "/api/recurring", {
    title: "Taxe", kind: "smoothed_provision", amount: 120, frequency: "annual",
    account_id: main, provisioned_so_far: 120, next_due_date: soon,
  });
  await page.reload();
  await page.getByRole("button", { name: "Ouvrir le centre de notifications" }).click();
  const bell = page.getByRole("dialog", { name: "Centre de notifications" });
  const repatriate = bell.getByRole("button", { name: /^Rapatrier/ });

  await page.route("**/api/transactions", (route) =>
    route.fulfill({ status: 500, json: { error: "Panne simulée" } })
  );
  await repatriate.click();
  await expect(page.getByText("Panne simulée")).toBeVisible();
  await expect(repatriate).toBeEnabled();
  await page.unroute("**/api/transactions");

  await repatriate.click();
  await expect.poll(async () => Number(bill(await read(), "Taxe")?.provisioned_so_far)).toBe(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Annuler", exact: true }).last().click();
  await expect.poll(async () => Number(bill(await read(), "Taxe")?.provisioned_so_far)).toBe(120);
});

test("the button for a tax document opens the tax options", async ({ page }) => {
  const { send } = await openApp(page);
  await send("POST", "/api/auth", {
    action: "update_profile",
    enabled_modules: { taxes: true, commitments: true, lissage: true, csvImport: true },
  });
  await page.goto("/?visit=5#impots");
  await page.getByRole("button", { name: "Impôts (Tax-on-web)" }).click();
  await page.getByRole("button", { name: "Ajouter une pièce" }).click();
  await expect(page.getByText("Étiquette Tax-on-web")).toBeVisible();
});

test("a repayment plan can be renegotiated", async ({ page }) => {
  const { send, main, read } = await openApp(page);
  await createPlan(send, main);
  await send("POST", "/api/auth", {
    action: "update_profile",
    enabled_modules: { taxes: true, commitments: true, lissage: true, csvImport: true },
  });
  await page.goto("/?visit=6#impots");
  await page.getByRole("button", { name: "Renégocier" }).click();
  const sheet = page.getByRole("dialog");
  const [remaining, monthly, months] = [0, 1, 2].map((index) => sheet.locator("input").nth(index));
  await remaining.fill("500");
  await monthly.fill("50");
  await months.fill("10");
  await sheet.locator("button[type=submit]").click();
  await expect.poll(async () => Number((await read()).commitments[0].remaining_balance)).toBe(500);
  const [plan] = (await read()).commitments;
  expect(plan.status).toBe("active");
  expect(Number(plan.phases[0].monthly_amount)).toBe(50);
  expect(plan.phases[0].months_count).toBe(10);
});
