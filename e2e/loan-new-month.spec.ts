import { expect, test } from "@playwright/test";
import { openApp } from "./helpers";

/** YYYY-MM, some months after the current one. */
function monthFromNow(offset: number): string {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() + offset, 15);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

test("a new month lowers a loan only when the previous one was ticked", async ({ page }) => {
  const { send, read } = await openApp(page);
  const loan = {
    kind: "fixed_bill", amount: 100, frequency: "monthly", loan_end_month: monthFromNow(3),
  };
  await send("POST", "/api/recurring", { ...loan, title: "Crédit moto" });
  await send("POST", "/api/recurring", { ...loan, title: "Crédit de Paul", tracked_only: true });
  const bill = (await read()).recurringItems.find((item) => item.title === "Crédit moto")!;
  const tick = (paid: boolean) =>
    send("PATCH", "/api/recurring", {
      id: bill.id, action: "toggle_month_paid", year_month: monthFromNow(0), paid,
    });
  // Changing the end date later does not restart the count.
  await send("PATCH", "/api/recurring", { id: bill.id, loan_end_month: monthFromNow(4) });
  await send("PATCH", "/api/recurring", { id: bill.id, loan_end_month: monthFromNow(3) });

  const bills = page.locator("#section-factures-mensuelles");
  const followed = page.getByRole("region", { name: "Crédits suivis" });
  const openBills = async () => {
    await page.reload();
    await page.getByRole("button", { name: "Factures" }).first().click();
  };
  await openBills();
  await expect(bills).toContainText(/Reste 400,00\s€/);
  await expect(bills).not.toContainText("À vérifier");

  await page.clock.setFixedTime(new Date(`${monthFromNow(1)}-10T12:00:00`));
  await openBills();
  for (const card of [bills, followed]) {
    await expect(card).toContainText(/Reste 400,00\s€/);
    await expect(card).toContainText("À vérifier");
  }

  await tick(true);
  await openBills();
  await expect(bills).toContainText(/Reste 300,00\s€/);
  await expect(bills).not.toContainText("À vérifier");
  await tick(false);
  await openBills();
  await expect(bills).toContainText(/Reste 400,00\s€/);

  // Past the end date, the months left out are still to pay.
  await page.clock.setFixedTime(new Date(`${monthFromNow(5)}-10T12:00:00`));
  await openBills();
  await expect(bills).toContainText(/Reste 400,00\s€/);
  await expect(bills).not.toContainText("Terminé");
});
