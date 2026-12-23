import { getMonthlyCommitmentCost, round2, toMonthlyAmount } from "./budget";
import type { Commitment, RecurringItem } from "./types";

export interface DoubleDebt {
  bill: RecurringItem;
  commitment: Commitment;
  amount: number;
}

/** Words that say what kind of payment it is, not which debt it is. */
const GENERIC_WORDS = new Set([
  "avec", "dans", "les", "des", "pour", "par", "sur", "une", "mon", "mes",
  "plan", "facture", "paiement", "mensuel", "mensuelle", "mensualite", "solde", "finances", "credit",
]);

function significantWords(text: string): Set<string> {
  const words = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .match(/[a-z]{3,}/g);
  // "impôts" and "impôt" are the same word here.
  return new Set((words ?? []).filter((w) => !GENERIC_WORDS.has(w)).map((w) => w.replace(/s$/, "")));
}

/**
 * Debts that look entered twice, once as a monthly bill and once as a commitment, so they are
 * taken twice from what is left. Same monthly amount and a word in common: a hint, never a proof.
 */
export function findDoubleDebts(bills: RecurringItem[], commitments: Commitment[]): DoubleDebt[] {
  const found: DoubleDebt[] = [];
  for (const commitment of commitments) {
    if (commitment.status !== "active" || commitment.remaining_balance <= 0) continue;
    const amount = round2(getMonthlyCommitmentCost(commitment));
    if (amount <= 0) continue;
    const words = significantWords(`${commitment.title} ${commitment.creditor}`);
    const bill = bills.find(
      (b) =>
        b.active &&
        b.kind === "fixed_bill" &&
        round2(toMonthlyAmount(b.amount, b.frequency)) === amount &&
        [...significantWords(b.title)].some((word) => words.has(word))
    );
    if (bill) found.push({ bill, commitment, amount });
  }
  return found;
}
