/**
 * Parseur intelligent de relevés bancaires (CSV & PDF) pour banques francophones et européennes :
 * Belfius, BNP Paribas Fortis, ING, CBC/KBC, Revolut, N26, Wise, BoursoBank,
 * Crédit Agricole, Société Générale, Crédit Mutuel, CIC, LCL, La Banque Postale, etc.
 */

import { round2 } from "@/lib/budget";
import { detectSmartCategory } from "@/lib/smart-categories";

export interface ParsedStatementItem {
  title: string;
  amount: number;
  kind: "income" | "expense";
  occurred_on: string;
  category: string;
  learned?: boolean;
}

export interface ParsedStatementResult {
  bankDetected: string | null;
  source: "csv" | "pdf";
  items: ParsedStatementItem[];
  skippedRows: number;
  learnedMatches: number;
  warnings: string[];
}

export interface PdfPositionedItem {
  str: string;
  x: number;
  y: number;
  width?: number;
}

const MAX_IMPORT_ITEMS = 500;

const FRENCH_MONTHS: Record<string, string> = {
  janv: "01",
  janvier: "01",
  jan: "01",
  fev: "02",
  fevr: "02",
  fevrier: "02",
  feb: "02",
  mars: "03",
  mar: "03",
  avr: "04",
  avril: "04",
  apr: "04",
  mai: "05",
  may: "05",
  juin: "06",
  jun: "06",
  juil: "07",
  juillet: "07",
  jul: "07",
  aout: "08",
  aug: "08",
  sept: "09",
  septembre: "09",
  sep: "09",
  oct: "10",
  octobre: "10",
  nov: "11",
  novembre: "11",
  dec: "12",
  decembre: "12",
};

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normalizeHeader(value: string): string {
  return stripAccents(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function detectBankFromText(text: string): string | null {
  const sample = stripAccents(text.slice(0, 4000)).toLowerCase();
  if (sample.includes("belfius")) return "Belfius";
  if (sample.includes("revolut")) return "Revolut";
  if (sample.includes("boursobank") || sample.includes("boursorama")) return "BoursoBank";
  if (sample.includes("credit agricole")) return "Crédit Agricole";
  if (sample.includes("bnp paribas") || sample.includes("fortis")) return "BNP Paribas";
  if (sample.includes("cbc banque") || sample.includes("kbc bank") || /\bkbc\b/.test(sample) || /\bcbc\b/.test(sample)) {
    return "CBC / KBC";
  }
  if (sample.includes("ing belgique") || sample.includes("ing belgium") || sample.includes("ing direct") || /\bing\b/.test(sample)) {
    return "ING";
  }
  if (sample.includes("societe generale")) return "Société Générale";
  if (sample.includes("credit mutuel")) return "Crédit Mutuel";
  if (sample.includes("banque postale")) return "La Banque Postale";
  if (sample.includes("caisse d'epargne") || sample.includes("caisse depargne")) return "Caisse d'Épargne";
  if (sample.includes("banque populaire")) return "Banque Populaire";
  if (sample.includes("fortuneo")) return "Fortuneo";
  if (sample.includes("transferwise") || /\bwise\b/.test(sample)) return "Wise";
  if (/\bn26\b/.test(sample)) return "N26";
  if (sample.includes("argenta")) return "Argenta";
  if (sample.includes("crelan")) return "Crelan";
  if (sample.includes("beobank")) return "Beobank";
  if (sample.includes("keytrade")) return "Keytrade Bank";
  if (sample.includes("hello bank")) return "Hello bank!";
  if (sample.includes("postfinance")) return "PostFinance";
  if (sample.includes("spuerkeess") || sample.includes("bcee")) return "Spuerkeess";
  return null;
}

/**
 * Parse un montant bancaire européen ou anglo-saxon :
 *  - EU : "-1.250,45", "+2 850,00 €", "42,50-", "− 19,99 EUR"
 *  - EN : "-1250.45", "1,250.45", "-12.90"
 *  - Suffixes : "42,50 DB" / "120,00 CR"
 */
export function parseBankAmount(raw: string): number | null {
  if (!raw) return null;
  let s = raw
    .replace(/\u00a0|\u202f|\u2009/g, " ")
    .replace(/EUR|USD|GBP|CHF|€|\$|£/gi, "")
    .replace(/[−–—]/g, "-")
    .trim();

  if (!s) return null;

  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1).trim();
  }
  if (/\b(?:DB|DEB|DEBIT)\b$/i.test(s)) {
    sign = -1;
    s = s.replace(/\b(?:DB|DEB|DEBIT)\b$/i, "").trim();
  } else if (/\b(?:CR|CRED|CREDIT)\b$/i.test(s)) {
    sign = 1;
    s = s.replace(/\b(?:CR|CRED|CREDIT)\b$/i, "").trim();
  }

  if (s.startsWith("-")) {
    sign = -1;
    s = s.slice(1).trim();
  } else if (s.startsWith("+")) {
    sign = 1;
    s = s.slice(1).trim();
  } else if (s.endsWith("-")) {
    sign = -1;
    s = s.slice(0, -1).trim();
  } else if (s.endsWith("+")) {
    sign = 1;
    s = s.slice(0, -1).trim();
  }

  // Retirer les espaces milliers
  s = s.replace(/\s+/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  let normalized = s;
  if (hasComma && hasDot) {
    // Le dernier séparateur est le séparateur décimal
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      normalized = s.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = s.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = s.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else if (parts.every((p, idx) => idx === 0 || p.length === 3)) {
      normalized = parts.join("");
    } else {
      return null;
    }
  } else if (hasDot) {
    const parts = s.split(".");
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = s;
    } else if (parts.every((p, idx) => idx === 0 || p.length === 3)) {
      normalized = parts.join("");
    } else {
      return null;
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num === 0 || num > 10_000_000) return null;
  return round2(num * sign);
}

/** Parse une date bancaire vers YYYY-MM-DD (accepte aussi DD/MM avec année de contexte). */
export function parseBankDate(raw: string, fallbackYear?: number): string | null {
  const s = stripAccents(raw).trim();
  if (!s) return null;

  // YYYY-MM-DD (optionnellement suivi d'heure, ex. Revolut "2026-03-14 10:22:01")
  const iso = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:\b|T|\s|$)/.exec(s);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (y >= 2000 && y <= 2099 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  // DD/MM/YYYY ou DD-MM-YYYY ou DD.MM.YYYY
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:\b|\s|$)/.exec(s);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    let y = Number(dmy[3]);
    if (y < 100) y += 2000;
    if (y >= 2000 && y <= 2099 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }

  // DD/MM ou DD-MM ou DD.MM (très fréquent dans les PDF Belfius & Crédit Agricole)
  if (fallbackYear) {
    const dm = /^(\d{1,2})[/.-](\d{1,2})(?:\b|\s|$)/.exec(s);
    if (dm) {
      const d = Number(dm[1]);
      const m = Number(dm[2]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${fallbackYear}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      }
    }

    // "14 mars" ou "14 mars 2026"
    const textDate = /^(\d{1,2})\s+([a-z]{3,9})\.?(?:\s+(\d{4}))?/i.exec(s);
    if (textDate) {
      const d = Number(textDate[1]);
      const monthCode = FRENCH_MONTHS[textDate[2].toLowerCase()];
      const y = textDate[3] ? Number(textDate[3]) : fallbackYear;
      if (monthCode && d >= 1 && d <= 31 && y >= 2000 && y <= 2099) {
        return `${y}-${monthCode}-${String(d).padStart(2, "0")}`;
      }
    }
  }

  return null;
}

/** Parse une ligne CSV en respectant les guillemets RFC-4180 (ex. "DELHAIZE, BRUXELLES"). */
export function parseCsvLine(line: string, sep: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Nettoie un libellé importé : supprime caractères de contrôle, BiDi spoofing,
 * balises HTML brutes et préfixes d'injection de formule tableur (=, +, @).
 */
function formatFriendlyAtmLabel(raw: string): string | null {
  const norm = stripAccents(raw).toLowerCase();
  if (!/retrait d['’]?especes|\bretrait\s+dab\b|\batm\s+withdrawal\b|\bbancontact\s*-\s*retrait\b/.test(norm)) {
    return null;
  }

  let network = "Retrait distributeur";
  if (norm.includes("batopin") || /\bcash\b/.test(norm)) network = "Retrait Point CASH";
  else if (norm.includes("bpost") || norm.includes("la poste")) network = "Retrait bpost";
  else if (norm.includes("crelan")) network = "Retrait Crelan";
  else if (norm.includes("belfius")) network = "Retrait Belfius";
  else if (norm.includes("fortis") || norm.includes("bnp")) network = "Retrait BNP Paribas Fortis";
  else if (/\bing\b/.test(norm)) network = "Retrait ING";
  else if (/\bcbc\b|\bkbc\b/.test(norm)) network = "Retrait CBC / KBC";
  else if (norm.includes("argenta")) network = "Retrait Argenta";

  const cityMatch = raw.match(/\b\d{4}\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s'-]{2,26}?)(?:\s+BE\b|\s+-\s+|\s+·|$)/i);
  if (cityMatch?.[1]) {
    const city = cityMatch[1]
      .trim()
      .toLowerCase()
      .replace(/(^|[\s-])([a-zà-ÿ])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
    if (city && !/^Be$/i.test(city)) {
      return `${network} · ${city}`;
    }
  }
  return network;
}

function cleanLabel(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[=+@\-:|•·/]+|[-:|•·/]+$/g, "")
    .trim();
  if (!cleaned) return "Opération importée";
  const friendlyAtm = formatFriendlyAtmLabel(cleaned);
  if (friendlyAtm) return friendlyAtm.slice(0, 110);
  return cleaned.slice(0, 110);
}

interface CsvColumnMap {
  headerIndex: number;
  sep: string;
  dateIdx: number;
  amountIdx: number;
  debitIdx: number;
  creditIdx: number;
  labelIndices: number[];
  statusIdx: number;
  balanceIndices: Set<number>;
}

function detectCsvColumns(lines: string[]): CsvColumnMap | null {
  const maxScan = Math.min(lines.length, 25);

  for (let i = 0; i < maxScan; i++) {
    const line = lines[i];
    const semiCount = (line.match(/;/g) || []).length;
    const commaCount = (line.match(/,/g) || []).length;
    const tabCount = (line.match(/\t/g) || []).length;
    const sep =
      tabCount >= semiCount && tabCount >= commaCount && tabCount >= 2
        ? "\t"
        : semiCount >= commaCount && semiCount >= 1
          ? ";"
          : ",";

    const cols = parseCsvLine(line, sep).map(normalizeHeader);
    if (cols.length < 3) continue;

    let dateIdx = -1;
    let secondaryDateIdx = -1;
    let amountIdx = -1;
    let debitIdx = -1;
    let creditIdx = -1;
    let statusIdx = -1;
    const labelIndices: number[] = [];
    const balanceIndices = new Set<number>();

    cols.forEach((col, idx) => {
      if (!col) return;

      // Exclure explicitement les colonnes de solde / balance
      if (
        col === "solde" ||
        col === "balance" ||
        col === "saldo" ||
        col.includes("accountbalance") ||
        col.includes("running balance") ||
        col.includes("nouveau solde") ||
        col.includes("ancien solde")
      ) {
        balanceIndices.add(idx);
        return;
      }

      // Statut (ex. Revolut State = COMPLETED / REVERTED / FAILED)
      if (col === "state" || col === "statut" || col === "status") {
        statusIdx = idx;
        return;
      }

      // Dates
      if (
        col === "date" ||
        col === "dateop" ||
        col.includes("date comptable") ||
        col.includes("date de comptabilisation") ||
        col.includes("date d execution") ||
        col.includes("date execution") ||
        col.includes("date operation") ||
        col.includes("completed date") ||
        col.includes("started date") ||
        col.includes("boekingsdatum") ||
        col === "datum"
      ) {
        if (dateIdx === -1 || col.includes("completed") || col.includes("comptab") || col.includes("dateop")) {
          dateIdx = idx;
        }
        return;
      }
      if (col.includes("date") || col.includes("datum")) {
        if (secondaryDateIdx === -1) secondaryDateIdx = idx;
        return;
      }

      // Débit / Crédit séparés (Crédit Agricole, SG, CBC/KBC, LBP)
      if (
        col === "debit" ||
        col.startsWith("debit ") ||
        col.includes("debit eur") ||
        col === "sortie" ||
        col === "retrait"
      ) {
        debitIdx = idx;
        return;
      }
      if (
        col === "credit" ||
        col.startsWith("credit ") ||
        col.includes("credit eur") ||
        col === "entree" ||
        col === "versement"
      ) {
        creditIdx = idx;
        return;
      }

      // Montant signé (exclure les frais "fee")
      if (
        (col === "montant" ||
          col === "amount" ||
          col === "bedrag" ||
          col.startsWith("montant ") ||
          col.startsWith("amount ")) &&
        !col.includes("fee") &&
        !col.includes("frais")
      ) {
        if (amountIdx === -1) amountIdx = idx;
        return;
      }

      // Libellés / Contreparties / Communications (ordonnés par pertinence)
      if (
        col.includes("nom contrepartie") ||
        col.includes("nom de la contrepartie") ||
        col === "payee" ||
        col === "merchant" ||
        col === "beneficiaire" ||
        col === "libelle" ||
        col === "libelles" ||
        col === "label" ||
        col === "description" ||
        col === "communication" ||
        col === "communications" ||
        col === "payment reference" ||
        col === "details" ||
        col === "message" ||
        col === "transaction" ||
        col === "contrepartie" ||
        col.includes("naam tegenpartij") ||
        col === "omschrijving"
      ) {
        labelIndices.push(idx);
      }
    });

    if (dateIdx === -1) dateIdx = secondaryDateIdx;

    const hasAmountScheme = amountIdx !== -1 || (debitIdx !== -1 && creditIdx !== -1);
    if (dateIdx !== -1 && hasAmountScheme) {
      return {
        headerIndex: i,
        sep,
        dateIdx,
        amountIdx,
        debitIdx,
        creditIdx,
        labelIndices,
        statusIdx,
        balanceIndices,
      };
    }
  }

  return null;
}

/**
 * Parse un fichier CSV bancaire (toutes banques francophones et européennes).
 */
export function parseBankStatementCsv(
  rawText: string,
  options?: {
    fallbackDate?: string;
    lookupLearnedCategory?: (label: string) => string | null;
  }
): ParsedStatementResult {
  const cleanText = rawText.replace(/^\uFEFF/, "");
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const bankDetected = detectBankFromText(cleanText);
  const warnings: string[] = [];

  if (lines.length < 2) {
    return {
      bankDetected,
      source: "csv",
      items: [],
      skippedRows: 0,
      learnedMatches: 0,
      warnings: ["Le fichier CSV semble vide ou ne contient pas de lignes d'opérations."],
    };
  }

  const colMap = detectCsvColumns(lines);
  const items: ParsedStatementItem[] = [];
  let skippedRows = 0;
  let learnedMatches = 0;

  if (colMap) {
    for (let i = colMap.headerIndex + 1; i < lines.length && items.length < MAX_IMPORT_ITEMS; i++) {
      const cols = parseCsvLine(lines[i], colMap.sep);
      if (cols.length < 2) {
        skippedRows += 1;
        continue;
      }

      // Ignorer les opérations annulées / échouées (ex. Revolut REVERTED / FAILED)
      if (colMap.statusIdx !== -1) {
        const st = (cols[colMap.statusIdx] || "").trim().toUpperCase();
        if (st && /^(REVERTED|FAILED|DECLINED|CANCELLED|ANNULE|REFUSE)/.test(st)) {
          skippedRows += 1;
          continue;
        }
      }

      const isoDate = parseBankDate(cols[colMap.dateIdx] || "");
      if (!isoDate) {
        skippedRows += 1;
        continue;
      }

      let signedAmount: number | null = null;
      if (colMap.amountIdx !== -1) {
        signedAmount = parseBankAmount(cols[colMap.amountIdx] || "");
      }
      if (signedAmount === null && (colMap.debitIdx !== -1 || colMap.creditIdx !== -1)) {
        const debitVal = colMap.debitIdx !== -1 ? parseBankAmount(cols[colMap.debitIdx] || "") : null;
        const creditVal = colMap.creditIdx !== -1 ? parseBankAmount(cols[colMap.creditIdx] || "") : null;
        if (debitVal !== null && creditVal === null) {
          signedAmount = -Math.abs(debitVal);
        } else if (creditVal !== null && debitVal === null) {
          signedAmount = Math.abs(creditVal);
        } else if (debitVal !== null && creditVal !== null) {
          signedAmount = round2(Math.abs(creditVal) - Math.abs(debitVal));
        }
      }

      if (signedAmount === null || signedAmount === 0) {
        skippedRows += 1;
        continue;
      }

      // Construire le meilleur libellé (contrepartie + détail sans doublon)
      const labelParts: string[] = [];
      for (const idx of colMap.labelIndices) {
        const val = (cols[idx] || "").trim();
        if (!val || val.length < 2) continue;
        if (/^[A-Z]{2}\d{10,}/.test(val.replace(/\s+/g, ""))) continue;
        if (/^(EUR|USD|GBP|CHF)$/i.test(val)) continue;
        const normVal = val.toLowerCase();
        if (!labelParts.some((p) => p.toLowerCase().includes(normVal) || normVal.includes(p.toLowerCase()))) {
          labelParts.push(val);
        }
        if (labelParts.join(" · ").length >= 70) break;
      }

      const fullRowText = cols.join(" ");
      const friendlyAtm = signedAmount < 0 ? formatFriendlyAtmLabel(fullRowText) : null;
      const title = friendlyAtm ?? cleanLabel(labelParts.join(" · "));
      const kind: "income" | "expense" = signedAmount >= 0 ? "income" : "expense";
      const learnedCat = kind === "expense" ? options?.lookupLearnedCategory?.(title) ?? null : null;
      if (learnedCat) learnedMatches += 1;
      const detected = detectSmartCategory(title);

      items.push({
        title,
        amount: round2(Math.abs(signedAmount)),
        kind,
        occurred_on: isoDate,
        category:
          kind === "income"
            ? "Revenus"
            : friendlyAtm
              ? "Retrait espèces"
              : learnedCat ?? detected?.id ?? "Vie courante",
        learned: Boolean(learnedCat),
      });
    }
  } else {
    // Repli générique si le CSV n'a aucun en-tête standard
    const header = lines[0];
    const sep = (header.match(/;/g)?.length ?? 0) >= (header.match(/,/g)?.length ?? 0) ? ";" : ",";
    const fallbackDate = options?.fallbackDate || new Date().toISOString().slice(0, 10);

    for (let i = 1; i < lines.length && items.length < MAX_IMPORT_ITEMS; i++) {
      const cols = parseCsvLine(lines[i], sep);
      if (cols.length < 2) {
        skippedRows += 1;
        continue;
      }

      const dateCol = cols.find((c) => parseBankDate(c) !== null);
      const isoDate = (dateCol && parseBankDate(dateCol)) || fallbackDate;

      // Collecter tous les montants valides (en évitant les IBAN et codes postaux)
      const numericCols: { idx: number; val: number; raw: string }[] = [];
      for (let idx = 0; idx < cols.length; idx++) {
        const c = cols[idx];
        if (!c || c === dateCol) continue;
        if (/^[A-Z]{2}\d{2}/.test(c.replace(/\s+/g, ""))) continue;
        if (/^\d{4,6}$/.test(c.trim())) continue; // évite code postal / n° séquence
        const v = parseBankAmount(c);
        if (v !== null) numericCols.push({ idx, val: v, raw: c });
      }
      if (numericCols.length === 0) {
        skippedRows += 1;
        continue;
      }
      // Si 2 colonnes numériques se suivent à droite (ex. Montant + Solde), préférer la première !
      const chosen = numericCols[0];

      const labelCol =
        cols.find(
          (c, idx) =>
            c !== dateCol &&
            idx !== chosen.idx &&
            c.length > 2 &&
            !/^(EUR|USD|GBP|CHF)$/i.test(c) &&
            !/^[A-Z]{2}\d{10,}/.test(c.replace(/\s+/g, "")) &&
            parseBankAmount(c) === null
        ) ?? "Opération importée";

      const title = cleanLabel(labelCol);
      const kind: "income" | "expense" = chosen.val >= 0 ? "income" : "expense";
      const learnedCat = kind === "expense" ? options?.lookupLearnedCategory?.(title) ?? null : null;
      if (learnedCat) learnedMatches += 1;
      const detected = detectSmartCategory(title);

      items.push({
        title,
        amount: round2(Math.abs(chosen.val)),
        kind,
        occurred_on: isoDate,
        category: kind === "income" ? "Revenus" : learnedCat ?? detected?.id ?? "Vie courante",
        learned: Boolean(learnedCat),
      });
    }
  }

  if (items.length === 0) {
    warnings.push(
      "Aucune opération valide détectée. Vérifiez que votre fichier est bien un relevé bancaire CSV (ou essayez en PDF)."
    );
  }

  return {
    bankDetected,
    source: "csv",
    items,
    skippedRows,
    learnedMatches,
    warnings,
  };
}

// ============================================================================
// EXTRACTEUR HAUTE PRÉCISION DE RELEVÉS BANCAIRES PDF (Belfius, BNP, ING, etc.)
// ============================================================================

const PDF_NOISE_PATTERNS: RegExp[] = [
  /\b(?:ancien|nouveau|precedent|initial|final)\s+solde\b/i,
  /\bsolde\s+(?:au|du|precedent|reporte|final|initial|crediteur|debiteur|de\s+cloture|d'ouverture)\b/i,
  /\b(?:opening|closing|starting|ending)\s+balance\b/i,
  /\b(?:vorig|nieuw|begin|eind)\s*saldo\b/i,
  /\btotal\s+(?:des\s+)?(?:operations|mouvements|debits?|credits?|sorties|entrees)\b/i,
  /\breport\s+(?:au|du|page)\b/i,
  /^page\s+\d+\s*(?:\/|sur|of)\s*\d+/i,
  /\b(?:belfius\s+banque|bnp\s+paribas\s+fortis|ing\s+belgique|kbc\s+bank|cbc\s+banque|fsma|rpm\s+bruxelles|tva\s+be)\b/i,
  /\bsi\s+vous\s+constatez\s+une\s+erreur\b/i,
  /\bextrait\s+de\s+compte\s+n/i,
  /\breleve\s+(?:de\s+compte|d'identite|bancaire)\b/i,
  /\bmontant\s+en\s+eur/i,
];

const PDF_CONTINUATION_IGNORE: RegExp[] = [
  /^(?:date|libelle|montant|debit|credit|solde|valeur|communication|details?|page\s+\d)/i,
  /^(?:iban|bic|swift|compte\s+n|extrait\s+n|periode|titulaire|rue|avenue|boulevard|\d{4}\s+[a-z]+)/i,
  /^(?:reference|ref\.?|n°\s*de\s*carte|carte\s+n°|terminal|heure\s*:)/i,
];

interface VisualPdfRow {
  y: number;
  items: PdfPositionedItem[];
  text: string;
}

function buildVisualRows(pageItems: PdfPositionedItem[]): VisualPdfRow[] {
  const clean = pageItems.filter((it) => it.str && it.str.trim().length > 0);
  if (clean.length === 0) return [];

  // Trier de haut en bas (Y décroissant en coordonnées PDF), puis gauche à droite (X croissant)
  const sorted = [...clean].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: VisualPdfRow[] = [];
  for (const item of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - item.y) <= 3.8) {
      last.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item], text: "" });
    }
  }

  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    let line = "";
    let prevEndX = -1;
    for (const part of row.items) {
      const token = part.str.trim();
      if (!token) continue;
      if (prevEndX >= 0) {
        const gap = part.x - prevEndX;
        line += gap > 14 ? "  " : " ";
      }
      line += token;
      prevEndX = part.x + (part.width ?? token.length * 4.5);
    }
    row.text = line.trim();
  }

  return rows;
}

function detectStatementYear(fullText: string): number {
  const yearMatches = fullText.match(/\b(20[1-3]\d)\b/g);
  if (!yearMatches || yearMatches.length === 0) return new Date().getFullYear();

  // Privilégier l'année la plus fréquente dans les dates complètes (DD/MM/YYYY ou YYYY-MM-DD)
  const dateYears = fullText.match(/(?:\d{2}[/.-]\d{2}[/.-](20[1-3]\d)|(20[1-3]\d)-\d{2}-\d{2})/g);
  const counts = new Map<number, number>();
  const source = dateYears && dateYears.length > 0 ? dateYears : yearMatches;
  for (const token of source) {
    const m = /(20[1-3]\d)/.exec(token);
    if (!m) continue;
    const yr = Number(m[1]);
    counts.set(yr, (counts.get(yr) ?? 0) + 1);
  }
  let bestYear = new Date().getFullYear();
  let bestCount = 0;
  for (const [yr, c] of counts.entries()) {
    if (c > bestCount) {
      bestCount = c;
      bestYear = yr;
    }
  }
  return bestYear;
}

function isNoiseLine(text: string): boolean {
  const norm = stripAccents(text).trim();
  if (norm.length < 4) return true;
  return PDF_NOISE_PATTERNS.some((re) => re.test(norm));
}

function inferKindFromKeywords(label: string): "income" | "expense" | null {
  const norm = stripAccents(label).toLowerCase();
  if (
    /\b(salaire|remuneration|traitement|virement\s+recu|virement\s+en\s+votre\s+faveur|remboursement|allocation|prime|versement\s+recu|credit\s+en\s+compte|pension|indemnite)\b/.test(
      norm
    )
  ) {
    return "income";
  }
  if (
    /\b(paiement|bancontact|maestro|visa|mastercard|carte|domiciliation|prelevement|retrait|achat|facture|virement\s+emis|virement\s+europeen\s+vers|frais|cotisation|loyer|assurance)\b/.test(
      norm
    )
  ) {
    return "expense";
  }
  return null;
}

/**
 * Extrait les opérations depuis un relevé bancaire PDF (pages avec coordonnées X/Y ou texte brut).
 */
export function parseBankStatementPdfPages(
  pages: PdfPositionedItem[][],
  fallbackPlainText?: string,
  options?: {
    lookupLearnedCategory?: (label: string) => string | null;
  }
): ParsedStatementResult {
  const allRowsPerPage: VisualPdfRow[][] = pages.map(buildVisualRows);
  const combinedText =
    allRowsPerPage.flatMap((rows) => rows.map((r) => r.text)).join("\n") || fallbackPlainText || "";
  const bankDetected = detectBankFromText(combinedText);
  const statementYear = detectStatementYear(combinedText);

  const items: ParsedStatementItem[] = [];
  let skippedRows = 0;
  let learnedMatches = 0;
  const warnings: string[] = [];

  // Regex de date en début de ligne : DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, YYYY-MM-DD, DD/MM, ou "14 mars"
  const leadingDateRe =
    /^(\d{4}[/.-]\d{2}[/.-]\d{2}|\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|\d{1,2}\s+(?:janv?\.?|f[eé]vr?\.?|mars|avr\.?|mai|juin|juil\.?|ao[uû]t|sept?\.?|oct\.?|nov\.?|d[eé]c\.?)(?:\s+\d{4})?)\b/i;

  // Regex de montant en fin de ligne ou colonne droite (ex: -42,50 | +2.850,00 | 42,50- | 1 250,00 €)
  const amountTokenRe =
    /([+\-−–]?\s*\d{1,3}(?:[\s.\u00a0\u202f]\d{3})*[.,]\d{2}\s*[+\-−–]?(?:\s*(?:EUR|€|CR|DB))?|\b[+\-−–]?\d+[.,]\d{2}\s*[+\-−–]?(?:\s*(?:EUR|€|CR|DB))?)/gi;

  for (const pageRows of allRowsPerPage) {
    // Détecter d'éventuelles colonnes séparées Débit / Crédit / Solde sur cette page via l'en-tête
    let debitX: number | null = null;
    let creditX: number | null = null;
    let balanceX: number | null = null;

    for (const row of pageRows.slice(0, 25)) {
      const rowNorm = stripAccents(row.text).toLowerCase();
      if (
        (rowNorm.includes("debit") && rowNorm.includes("credit")) ||
        (rowNorm.includes("montant") && (rowNorm.includes("solde") || rowNorm.includes("date")))
      ) {
        for (const token of row.items) {
          const tn = stripAccents(token.str).toLowerCase().trim();
          if (tn === "debit" || tn.startsWith("debit ")) debitX = token.x;
          else if (tn === "credit" || tn.startsWith("credit ")) creditX = token.x;
          else if (tn === "solde" || tn === "balance" || tn === "saldo") balanceX = token.x;
        }
      }
    }

    for (let rIdx = 0; rIdx < pageRows.length && items.length < MAX_IMPORT_ITEMS; rIdx++) {
      const row = pageRows[rIdx];
      const text = row.text;
      if (!text || isNoiseLine(text)) continue;

      const dateMatch = leadingDateRe.exec(text);
      if (!dateMatch) continue;

      const isoDate = parseBankDate(dateMatch[1], statementYear);
      if (!isoDate) continue;

      // Chercher les candidats montants sur cette ligne (avec leurs positions X si disponibles)
      const amountCandidates: { raw: string; val: number; x: number | null; explicitSign: boolean }[] = [];

      for (const token of row.items) {
        const s = token.str.trim();
        if (!s) continue;
        // Ignorer la date elle-même
        if (s === dateMatch[1].trim()) continue;
        // Ignorer un IBAN ou numéro d'extrait
        if (/^[A-Z]{2}\d{2}/.test(s.replace(/\s+/g, ""))) continue;

        const m = [...s.matchAll(amountTokenRe)];
        for (const hit of m) {
          const rawAmt = hit[1].trim();
          // Ignorer un faux positif type "14.03" (date DD.MM)
          if (/^\d{2}\.\d{2}$/.test(rawAmt) && Number(rawAmt.slice(0, 2)) <= 31 && Number(rawAmt.slice(3)) <= 12 && token.x < 180) {
            continue;
          }
          const parsed = parseBankAmount(rawAmt);
          if (parsed !== null) {
            const explicitSign = /[+\-−–]|\b(?:CR|DB)\b/i.test(rawAmt);
            amountCandidates.push({ raw: rawAmt, val: parsed, x: token.x, explicitSign });
          }
        }
      }

      // Fallback regex sur toute la ligne si le montant était scindé en plusieurs fragments PDF (ex. "-" + "42,50")
      if (amountCandidates.length === 0) {
        const restAfterDate = text.slice(dateMatch[0].length);
        const hits = [...restAfterDate.matchAll(amountTokenRe)];
        for (const hit of hits) {
          const rawAmt = hit[1].trim();
          const parsed = parseBankAmount(rawAmt);
          if (parsed !== null) {
            const explicitSign = /[+\-−–]|\b(?:CR|DB)\b/i.test(rawAmt);
            amountCandidates.push({ raw: rawAmt, val: parsed, x: null, explicitSign });
          }
        }
      }

      if (amountCandidates.length === 0) {
        skippedRows += 1;
        continue;
      }

      // Si une colonne Solde/Balance est détectée à droite, exclure le candidat le plus proche de balanceX
      let filteredCandidates = amountCandidates;
      if (balanceX !== null && amountCandidates.length >= 2) {
        const nonBalance = amountCandidates.filter(
          (c) => c.x === null || Math.abs(c.x - balanceX!) > 35
        );
        if (nonBalance.length > 0) filteredCandidates = nonBalance;
      } else if (amountCandidates.length >= 2) {
        // S'il y a 2 montants en fin de ligne sans en-tête (souvent Montant + Solde chez Revolut/Wise/BNP),
        // préférer celui qui a un signe explicite ou le premier des deux
        const withSign = amountCandidates.filter((c) => c.explicitSign);
        filteredCandidates = withSign.length > 0 ? [withSign[0]] : [amountCandidates[0]];
      }

      const chosen = filteredCandidates[filteredCandidates.length - 1];
      let signedVal = chosen.val;

      // Si pas de signe explicite mais colonnes Débit/Crédit détectées, utiliser la position X !
      if (!chosen.explicitSign && chosen.x !== null && debitX !== null && creditX !== null) {
        const distDebit = Math.abs(chosen.x - debitX);
        const distCredit = Math.abs(chosen.x - creditX);
        signedVal = distCredit < distDebit ? Math.abs(chosen.val) : -Math.abs(chosen.val);
      }

      // Extraire le libellé de la ligne (sans la date, ni une éventuelle 2e date valeur, ni les montants)
      let rawDesc = text.slice(dateMatch[0].length).trim();
      // Retirer une 2e date immédiate (date valeur)
      const secondDate = leadingDateRe.exec(rawDesc);
      if (secondDate) {
        rawDesc = rawDesc.slice(secondDate[0].length).trim();
      }
      // Retirer les montants détectés en fin de ligne
      for (const cand of amountCandidates) {
        const idx = rawDesc.lastIndexOf(cand.raw);
        if (idx >= 0) {
          rawDesc = (rawDesc.slice(0, idx) + " " + rawDesc.slice(idx + cand.raw.length)).trim();
        }
      }
      rawDesc = rawDesc.replace(/\b(?:EUR|USD|GBP|CHF)\b/gi, "").trim();

      // Lire 1 à 2 lignes de continuation juste en dessous (ex. nom du commerçant Belfius sur ligne 2)
      const continuationParts: string[] = [];
      for (let look = 1; look <= 2 && rIdx + look < pageRows.length; look++) {
        const nextRow = pageRows[rIdx + look];
        if (!nextRow.text) break;
        if (leadingDateRe.test(nextRow.text)) break; // nouvelle opération !
        if (isNoiseLine(nextRow.text)) break;
        // Si la ligne suivante contient un montant isolé (sous-total), arrêter
        if ([...nextRow.text.matchAll(amountTokenRe)].length > 0 && nextRow.text.length < 30) break;
        const normNext = stripAccents(nextRow.text).trim();
        if (PDF_CONTINUATION_IGNORE.some((re) => re.test(normNext))) continue;
        // Retirer IBAN pur
        if (/^[A-Z]{2}\d{2}[\s0-9A-Z]{10,}$/.test(normNext)) continue;
        continuationParts.push(nextRow.text);
      }

      // Composer le libellé : si la ligne 1 est générique ("Paiement par carte Bancontact") et ligne 2 est le commerçant ("DELHAIZE LIEGE"), mettre le commerçant en avant !
      let fullLabel = rawDesc;
      if (continuationParts.length > 0) {
        const isGenericFirst =
          !rawDesc ||
          rawDesc.length < 4 ||
          /^(paiement|achat|virement|domiciliation|retrait|carte|bancontact|maestro|visa|mastercard)/i.test(
            stripAccents(rawDesc)
          );
        const extra = continuationParts[0];
        fullLabel = isGenericFirst ? `${extra}${rawDesc ? ` · ${rawDesc}` : ""}` : `${rawDesc} · ${extra}`;
      }

      const title = cleanLabel(fullLabel);

      // Si le PDF n'avait ni signe explicite ni colonnes Débit/Crédit, inférer via mots-clés (défaut: dépense)
      if (!chosen.explicitSign && (debitX === null || creditX === null)) {
        const inferred = inferKindFromKeywords(`${rawDesc} ${continuationParts.join(" ")}`);
        if (inferred === "income") {
          signedVal = Math.abs(signedVal);
        } else {
          signedVal = -Math.abs(signedVal);
        }
      }

      const kind: "income" | "expense" = signedVal >= 0 ? "income" : "expense";
      const learnedCat = kind === "expense" ? options?.lookupLearnedCategory?.(title) ?? null : null;
      if (learnedCat) learnedMatches += 1;
      const detected = detectSmartCategory(title);

      items.push({
        title,
        amount: round2(Math.abs(signedVal)),
        kind,
        occurred_on: isoDate,
        category: kind === "income" ? "Revenus" : learnedCat ?? detected?.id ?? "Vie courante",
        learned: Boolean(learnedCat),
      });
    }
  }

  if (items.length === 0) {
    warnings.push(
      "Aucune opération bancaire détectée dans ce PDF. Vérifiez qu'il s'agit bien d'un extrait de compte officiel (texte sélectionnable, non scanné)."
    );
  }

  return {
    bankDetected,
    source: "pdf",
    items,
    skippedRows,
    learnedMatches,
    warnings,
  };
}
