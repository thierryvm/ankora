/**
 * Reads an amount the way people type it in Belgium: "12,50", "1 250,50", "1.250,50" or "1.250".
 * Returns NaN when the text is not an amount, so that the form can say so.
 */
export function parseAmount(raw: string): number {
  let text = raw.replace(/[\s€']/g, "");
  if (text.lastIndexOf(",") > text.lastIndexOf(".")) {
    text = text.replace(/\./g, "").replace(",", ".");
  } else {
    text = text.replace(/,/g, "");
  }
  // Amounts have two decimals at most: a dot followed by three digits separates thousands.
  if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, "");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : Number.NaN;
}

/** Shows the browser's own message on the amount field that holds this text. */
export function reportInvalidAmount(form: HTMLFormElement, raw: string): void {
  const field = Array.from(
    form.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]')
  ).find((input) => input.value === raw);
  if (!field) return;
  field.setCustomValidity("Montant non reconnu. Exemple : 1250,50");
  field.reportValidity();
  field.addEventListener("input", () => field.setCustomValidity(""), { once: true });
}
