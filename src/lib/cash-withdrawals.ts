const CASH_WITHDRAWAL_RE =
  /\bretrait\s+(point\s+cash|bpost|crelan|belfius|bnp|ing|cbc|argenta|distributeur|dab)\b|\bretrait\s+(d['’]?\s*|en\s+)?esp[eè]ces|\bcash\s+avenue\b|\bbancontact\s*-\s*retrait\b/i;

/** Money taken from a cash machine; the fee a bank charges for it is a real expense. */
export function isCashWithdrawal(tx: { title: string; category: string }): boolean {
  if (/^\s*frais\b/i.test(tx.title)) return false;
  return CASH_WITHDRAWAL_RE.test(tx.title) || CASH_WITHDRAWAL_RE.test(tx.category);
}
