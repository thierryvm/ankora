import { getLocalYearMonth, getMonthlyCommitmentCost, round2, toMonthlyAmount } from "./budget";
import type { BootstrapPayload } from "./types";

type PositionData = Pick<BootstrapPayload, "accounts" | "recurringItems" | "commitments">;

/** What is really left today: current balances minus the bills still to come this month. */
export function computeLivePosition(data: PositionData, yearMonth: string = getLocalYearMonth()) {
  const total = (role: "daily" | "cash") =>
    round2(data.accounts.filter((a) => a.role === role).reduce((sum, a) => sum + a.balance, 0));
  const mainAccount = data.accounts.find((a) => a.role === "main") ?? data.accounts[0];
  const mainBalance = mainAccount?.balance ?? 0;
  const dailyBalance = total("daily");
  const cashBalance = total("cash");

  const unpaidFixedBills = data.recurringItems
    .filter((i) => i.active && i.kind === "fixed_bill" && !(i.paid_months ?? []).includes(yearMonth))
    .reduce((sum, i) => sum + toMonthlyAmount(i.amount, i.frequency), 0);
  const unpaidCommitments = data.commitments
    .filter(
      (c) =>
        c.status === "active" && c.remaining_balance > 0 && !(c.paid_months ?? []).includes(yearMonth)
    )
    .reduce((sum, c) => sum + getMonthlyCommitmentCost(c), 0);

  const remainingBillsThisMonth = round2(round2(unpaidFixedBills) + round2(unpaidCommitments));
  const mainFreeAfterBills = round2(mainBalance - remainingBillsThisMonth);
  return {
    mainBalance,
    currentAccountsTotal: round2(mainBalance + dailyBalance + cashBalance),
    remainingBillsThisMonth,
    mainFreeAfterBills,
    totalRealAvailable: round2(mainFreeAfterBills + dailyBalance + cashBalance),
  };
}
