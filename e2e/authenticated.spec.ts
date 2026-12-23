import { randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

interface Account {
  id: string;
  role: string;
  balance: number;
}
interface Payload {
  accounts: Account[];
  recurringItems: Array<{ id: string; title: string }>;
}

const ORIGIN = "http://localhost:3000";
const mainAccount = (payload: Payload): Account => {
  const account = payload.accounts.find((entry) => entry.role === "main");
  if (!account) throw new Error("Main account missing from the payload");
  return account;
};

async function register(request: APIRequestContext): Promise<Payload> {
  const response = await request.post("/api/auth", {
    headers: { origin: ORIGIN, "x-forwarded-for": `10.0.0.${randomBytes(1)[0]}` },
    data: {
      action: "register",
      email: `e2e-${randomBytes(6).toString("hex")}@example.com`,
      display_name: "Test",
      password: `Aa1${randomBytes(9).toString("hex")}`,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  return (await response.json()) as Payload;
}

test("a paid bill leaves the account balance once", async ({ request }) => {
  const { id } = mainAccount(await register(request));
  const headers = { origin: ORIGIN };
  await request.patch("/api/accounts", { headers, data: { id, balance: 1000 } });
  const created = (await (
    await request.post("/api/recurring", {
      headers,
      data: { title: "Loyer", kind: "fixed_bill", amount: 120, frequency: "monthly", account_id: id },
    })
  ).json()) as Payload;
  const bill = created.recurringItems.find((item) => item.title === "Loyer");
  const paid = await request.patch("/api/recurring", {
    headers,
    data: { id: bill?.id, action: "toggle_month_paid", year_month: "2026-12", sync_balance: true },
  });
  expect(paid.ok()).toBe(true);
  expect(Number(mainAccount((await paid.json()) as Payload).balance)).toBe(880);
});

test("a user can neither read nor change another user's account", async ({ playwright }) => {
  const alice = await playwright.request.newContext({ baseURL: ORIGIN });
  const bob = await playwright.request.newContext({ baseURL: ORIGIN });
  const { id } = mainAccount(await register(alice));
  await register(bob);
  const write = await bob.patch("/api/accounts", { headers: { origin: ORIGIN }, data: { id, balance: 1 } });
  expect(write.status()).toBe(404);
  expect(await (await bob.get("/api/bootstrap")).text()).not.toContain(id);
  await alice.dispose();
  await bob.dispose();
});

test("every main screen opens on a phone", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await register(page.request);
  await page.goto("/");
  await page.getByRole("button", { name: "Passer l'assistant" }).click();
  await page.getByRole("button", { name: "Compris" }).click();
  for (const [tab, title] of [
    ["Factures", "Factures & Lissage"],
    ["Comptes", "Comptes & Projets"],
    ["Dépenses", /Dépenses/],
    ["Accueil", "Ankora"],
  ] as const) {
    // The dock is one pointer surface, not buttons: tap where the label is drawn.
    const box = await page.getByText(tab, { exact: true }).locator("visible=true").last().boundingBox();
    if (!box) throw new Error(`Dock entry not found: ${tab}`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  }
  expect(errors).toEqual([]);
});
