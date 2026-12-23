import { round2 } from "@/lib/budget";

export interface StatementItem {
  title: string;
  amount: number;
  kind: "income" | "expense";
  occurred_on: string;
  category: string;
}

export interface KnownTransaction {
  account_id: string | null;
  occurred_on: string;
  amount: number;
  kind: string;
  title: string;
}

export interface PlannedImport {
  title: string;
  amount: number;
  kind: "income" | "expense" | "transfer";
  occurred_on: string;
  category: string;
  isCashWithdrawal: boolean;
}

const CASH_WITHDRAWAL_RE =
  /retrait\s+(point\s+cash|bpost|crelan|belfius|bnp|ing|cbc|argenta|distributeur|dab)|retrait d['’]?esp[eè]ces|cash\s+avenue|\bbancontact\s*-\s*retrait\b/i;

function cleanTitle(title: string): string {
  return (
    title
      .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>]/g, "")
      .replace(/^[=+@]+/, "")
      .trim()
      .slice(0, 120) || "Opération importée"
  );
}

function cleanCategory(category: string): string {
  return (
    category
      .replace(/[\u0000-\u001f\u007f-\u009f<>]/g, "")
      .trim()
      .slice(0, 60) || "Vie courante"
  );
}

/** A withdrawal may have been saved as an expense or as a transfer to cash: same key for both. */
function operationKey(tx: KnownTransaction): string {
  const direction = tx.kind === "income" ? "in" : "out";
  const title = tx.title.trim().toLowerCase().replace(/\s+/g, " ");
  return `${tx.account_id ?? "none"}|${tx.occurred_on}|${round2(tx.amount).toFixed(2)}|${direction}|${title}`;
}

/**
 * Chooses what to import from a statement. Two identical purchases on the same day are
 * both kept; a line is skipped only when that many copies are already saved.
 */
export function planStatementImport(
  items: StatementItem[],
  known: KnownTransaction[],
  target: { accountId: string | null; hasCashAccount: boolean }
): { planned: PlannedImport[]; skippedDuplicates: number } {
  const saved = new Map<string, number>();
  for (const tx of known) {
    const key = operationKey(tx);
    saved.set(key, (saved.get(key) ?? 0) + 1);
  }

  const planned: PlannedImport[] = [];
  let skippedDuplicates = 0;
  for (const item of items) {
    const title = cleanTitle(item.title);
    const key = operationKey({ ...item, title, account_id: target.accountId });
    const copiesLeft = saved.get(key) ?? 0;
    if (copiesLeft > 0) {
      saved.set(key, copiesLeft - 1);
      skippedDuplicates += 1;
      continue;
    }
    const isCashWithdrawal =
      item.kind === "expense" &&
      target.hasCashAccount &&
      CASH_WITHDRAWAL_RE.test(`${item.title} ${item.category}`);
    planned.push({
      title,
      amount: item.amount,
      kind: isCashWithdrawal ? "transfer" : item.kind,
      occurred_on: item.occurred_on,
      category: isCashWithdrawal ? "Retrait espèces" : cleanCategory(item.category),
      isCashWithdrawal,
    });
  }
  return { planned, skippedDuplicates };
}
