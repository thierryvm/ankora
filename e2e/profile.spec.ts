import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { authenticatorCode, openApp, openProfile, profileTab } from "./helpers";

test("two-factor setup survives a trip to the authenticator app and shows the backup codes", async ({
  page,
}) => {
  const { password } = await openApp(page);
  await openProfile(page, "Sécurité");
  const activate = page.getByRole("button", { name: "Activer la double authentification" });
  await activate.click();
  const code = page.locator("#ankora-2fa-setup-code");
  const askedPassword = page.locator("#ankora-2fa-password");
  await expect(code.or(askedPassword)).toBeVisible();
  if (await askedPassword.isVisible()) {
    await askedPassword.fill(password);
    await activate.click();
  }
  await expect(code).toBeVisible();
  const key = await page.getByRole("dialog").locator("code").first().innerText();

  // Coming back to Ankora refreshes the data, at most every 3 seconds.
  await page.waitForTimeout(3200);
  const refreshed = page.waitForResponse("**/api/bootstrap");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await refreshed;
  await page.waitForTimeout(300);
  await expect(code).toBeVisible();

  await code.fill(authenticatorCode(key));
  await page.getByRole("button", { name: "Confirmer et activer" }).click();
  await expect(page.getByText("Sauvegarde tes 8 codes de secours")).toBeVisible();
});

test("changing a setting neither moves the user nor erases what is being typed", async ({ page }) => {
  await openApp(page);
  await openProfile(page, "Profil");
  const name = page.getByRole("dialog").locator("form input[type=text]").first();
  await name.fill("Nouveau nom");
  await page.getByRole("button", { name: "Mode clair" }).click();
  await expect(page.getByRole("button", { name: "Mode sombre" })).toBeVisible();
  await expect(name).toHaveValue("Nouveau nom");

  await profileTab(page, "Retours").click();
  await page.getByPlaceholder(/Ajouter un filtre/).fill("Une idée");
  await page.getByRole("button", { name: "Envoyer le retour" }).click();
  await expect(page.getByText("Retour enregistré et notification", { exact: false })).toBeVisible();
  await expect(page.getByText("Mes retours envoyés (1)")).toBeVisible();
});

test("a refused save never says that it worked", async ({ page }) => {
  await openApp(page);
  await openProfile(page, "Épargne");
  const fail = { status: 500, json: { error: "Panne simulée" } };
  await page.route("**/api/settings", (route) => route.fulfill(fail));
  await page.getByRole("button", { name: "Enregistrer mes préférences" }).click();
  await expect(page.getByText("Panne simulée")).toBeVisible();
  await expect(page.getByText("Stratégie d'épargne enregistrée")).toHaveCount(0);

  await page.route("**/api/feedback", (route) => route.fulfill(fail));
  await profileTab(page, "Retours").click();
  const title = page.getByPlaceholder(/Ajouter un filtre/);
  await title.fill("Une idée");
  const refused = page.waitForResponse("**/api/feedback");
  await page.getByRole("button", { name: "Envoyer le retour" }).click();
  await refused;
  await expect(page.getByRole("button", { name: "Envoyer le retour" })).toBeEnabled();
  await expect(title).toHaveValue("Une idée");
  await expect(page.getByText("Retour enregistré et notification", { exact: false })).toHaveCount(0);
});

test("deleting a bank account from the profile asks first", async ({ page }) => {
  const { read } = await openApp(page);
  const before = (await read()).accounts.length;
  await openProfile(page, "Comptes");
  await page.getByRole("button", { name: "Supprimer ce compte" }).last().click();
  const confirm = page.getByRole("button", { name: "Confirmer : Supprimer ce compte" });
  await expect(confirm).toBeVisible();
  expect((await read()).accounts).toHaveLength(before);
  await confirm.click();
  await expect.poll(async () => (await read()).accounts.length).toBe(before - 1);
});

test("the export holds budgets, savings goals and messages too", async ({ page }) => {
  const { send } = await openApp(page);
  await send("POST", "/api/goals", { title: "Vacances", target_amount: 500 });
  await send("POST", "/api/budgets", { category: "Courses", monthly_limit: 300 });
  await page.reload();
  await openProfile(page, "Sécurité");
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: /Exporter toutes mes données/ }).click();
  const file = JSON.parse(await readFile(await (await started).path(), "utf8"));
  expect(file.savings_goals).toHaveLength(1);
  expect(file.category_budgets.length).toBeGreaterThan(0);
  expect(file.feedback).toEqual([]);
});

test("the sidebar opens the profile tab, not the last one visited", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: /Régler/ }).click();
  await expect(page.getByText("Stratégie d'épargne libre")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Profil, comptes & sécurité/ }).click();
  await expect(page.getByText("Prénom ou nom affiché")).toBeVisible();
});
