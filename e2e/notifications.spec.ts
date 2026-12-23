import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";

const ORIGIN = "http://localhost:3000";
const LOCAL_KEY = "ankora_dismissed_notifs_v1";
const REMINDER = /^Facture à régler · Internet/;
const NOON = new Date("2026-12-23T12:00:00+01:00");

const from = () => ({ origin: ORIGIN, "x-forwarded-for": `10.${[...randomBytes(3)].join(".")}` });

function newCredentials() {
  return {
    email: `bell-${randomBytes(6).toString("hex")}@example.com`,
    password: `Aa1${randomBytes(9).toString("hex")}`,
  };
}

/** A budget with one bill due today, and enough income for the weekly summary to exist. */
async function openAccount(page: Page, credentials: ReturnType<typeof newCredentials>) {
  await page.clock.setFixedTime(NOON);
  const headers = from();
  const created = await page.request.post("/api/auth", {
    headers,
    data: { action: "register", display_name: "Test", ...credentials },
  });
  expect(created.ok(), await created.text()).toBe(true);
  for (const item of [
    { title: "Internet", kind: "fixed_bill", amount: 50, due_day: 23 },
    { title: "Salaire", kind: "income", amount: 2000, due_day: 1 },
  ]) {
    const saved = await page.request.post("/api/recurring", {
      headers,
      data: { frequency: "monthly", ...item },
    });
    expect(saved.ok(), await saved.text()).toBe(true);
  }
}

async function openBell(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Ouvrir le centre de notifications" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Centre de notifications")).toBeVisible();
  return dialog;
}

async function markAllRead(page: Page) {
  const buttons = page.getByRole("dialog").getByRole("button", { name: "Marquer comme lu" });
  while ((await buttons.count()) > 0) {
    const left = (await buttons.count()) - 1;
    const answer = page.waitForResponse("**/api/notifications");
    await buttons.first().click();
    expect((await answer).ok()).toBe(true);
    await expect(buttons).toHaveCount(left);
  }
}

async function signInElsewhere(browser: Browser, credentials: ReturnType<typeof newCredentials>) {
  const page = await (await browser.newContext()).newPage();
  await page.clock.setFixedTime(NOON);
  const response = await page.request.post("/api/auth", {
    headers: from(),
    data: { action: "login", ...credentials },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return page;
}

test("a reminder read in one browser stays read in another", async ({ page, browser }) => {
  const credentials = newCredentials();
  await openAccount(page, credentials);
  const dialog = await openBell(page);
  await expect(dialog.getByText(REMINDER)).toBeVisible();
  await markAllRead(page);

  const other = await signInElsewhere(browser, credentials);
  const otherDialog = await openBell(other);
  await expect(otherDialog.getByText("Rappels actifs (0)")).toBeVisible();

  await otherDialog.getByRole("button", { name: /Tout réafficher/ }).click();
  await expect(otherDialog.getByText(REMINDER)).toBeVisible();
  await expect((await openBell(page)).getByText(REMINDER)).toBeVisible();
});

test("a reminder read before this change, or without network, reaches the account", async ({
  page,
  browser,
}) => {
  const credentials = newCredentials();
  await openAccount(page, credentials);
  const { recurringItems } = await (await page.request.get("/api/bootstrap")).json();
  const bill = recurringItems.find((item: { title: string }) => item.title === "Internet");
  await page.addInitScript(
    ([key, id]) => window.localStorage.setItem(key, JSON.stringify(["damaged entry", id])),
    [LOCAL_KEY, `notif-bill-${bill.id}-2026-12`]
  );
  const sent = page.waitForResponse("**/api/notifications");
  await page.goto("/");
  expect((await sent).ok()).toBe(true);
  await expect
    .poll(() => page.evaluate((key) => window.localStorage.getItem(key), LOCAL_KEY))
    .toBeNull();

  const other = await signInElsewhere(browser, credentials);
  await expect((await openBell(other)).getByText(REMINDER)).toBeHidden();
});

test("the weekly summary only shows on Sunday, once, and follows its switch", async ({ page }) => {
  await openAccount(page, newCredentials());
  const summary = page.getByRole("dialog").getByText(/bilan du dimanche|Rituel du dimanche ·/i);
  await openBell(page);
  await expect(summary).toHaveCount(0);

  await page.clock.setFixedTime(new Date("2026-12-27T12:00:00+01:00"));
  const dialog = await openBell(page);
  await expect(summary).toHaveCount(1);
  await expect(dialog.getByText(/rythme/)).toBeVisible();
  await dialog.getByRole("switch", { name: /dimanche/ }).click();
  await expect(summary).toHaveCount(0);
});

test("the read list only accepts reminder ids, and only from a signed-in user", async ({
  page,
  request,
}) => {
  const anonymous = await request.post("/api/notifications", {
    headers: from(),
    data: { ids: ["notif-a"] },
  });
  expect(anonymous.status()).toBe(401);
  await openAccount(page, newCredentials());
  for (const ids of [[], ["<script>"], ["x".repeat(200)], "notif-a"]) {
    const refused = await page.request.post("/api/notifications", { headers: from(), data: { ids } });
    expect(refused.status()).toBe(400);
  }
});
