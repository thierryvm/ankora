import { expect, test } from "@playwright/test";
import { openApp, profileTab } from "./helpers";

test("the savings strategy is set from the transfer plan, and the profile shows the same", async ({
  page,
}) => {
  const { send, main } = await openApp(page);
  await send("POST", "/api/recurring", {
    title: "Salaire", kind: "income", amount: 2000, frequency: "monthly", account_id: main,
  });
  await page.reload();
  await page.getByRole("button", { name: /Régler/ }).click();
  const sheet = page.getByRole("dialog", { name: "Régler mon épargne" });
  await expect(sheet).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Profil & Réglages" })).toHaveCount(0);

  await sheet.getByRole("button", { name: "Fixe (€)" }).click();
  await sheet.getByRole("button", { name: "150 € / mois" }).click();
  const save = sheet.getByRole("button", { name: "Enregistrer mes préférences" });

  await page.route("**/api/settings", (route) =>
    route.fulfill({ status: 500, json: { error: "Panne simulée" } })
  );
  await save.click();
  await expect(page.getByText("Panne simulée")).toBeVisible();
  await expect(sheet).toBeVisible();
  await page.unroute("**/api/settings");

  await save.click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Objectif 150,00\s€ · Régler$/ })).toBeVisible();

  await page.getByRole("button", { name: "Ouvrir le profil" }).click();
  await profileTab(page, "Épargne").click();
  await expect(page.getByText("Montant libre par mois").locator("..")).toContainText("150,00");
});
