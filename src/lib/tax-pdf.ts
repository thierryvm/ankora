/**
 * Générateur PDF 1.4 natif (zéro dépendance) pour le récapitulatif fiscal belge Tax-on-web.
 * Produit un vrai fichier .pdf A4 multi-pages compatible iOS, Android, macOS, Windows et Adobe Reader.
 */

export interface TaxPdfCategorySummary {
  code: string;
  label: string;
  taxOnWebCode: string;
  ficheRef?: string;
  total: number;
  count: number;
  deductibleNote?: string | null;
}

export interface TaxPdfEntry {
  occurred_on: string;
  title: string;
  taxOnWebCode: string;
  categoryLabel: string;
  receiptLabel: string | null;
  amount: number;
}

export interface TaxPdfPayload {
  year: number;
  grandTotal: number;
  estimatedSaving?: number;
  userName?: string;
  categories: TaxPdfCategorySummary[];
  entries: TaxPdfEntry[];
}

// Table de correspondance Unicode -> WinAnsi (Windows-1252) pour les caractères français et €
const WINANSI_SPECIAL: Record<number, number> = {
  0x20ac: 0x80, // €
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x0152: 0x8c, // Œ
  0x0153: 0x9c, // œ
  0x0178: 0x9f, // Ÿ
};

function toWinAnsiPdfString(input: string): string {
  const normalized = input
    .replace(/[\u00a0\u202f\u2009]/g, " ")
    .replace(/\r?\n/g, " ")
    .trim();

  let out = "(";
  for (let i = 0; i < normalized.length; i++) {
    const cp = normalized.charCodeAt(i);
    let byte: number;
    if (cp >= 0x20 && cp <= 0x7e) {
      byte = cp;
    } else if (cp >= 0xa0 && cp <= 0xff) {
      byte = cp;
    } else if (WINANSI_SPECIAL[cp] !== undefined) {
      byte = WINANSI_SPECIAL[cp];
    } else {
      byte = 0x20; // espace pour tout caractère hors WinAnsi (ex. emoji)
    }

    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += "\\" + String.fromCharCode(byte);
    } else if (byte < 0x20 || byte > 0x7e) {
      out += "\\" + byte.toString(8).padStart(3, "0");
    } else {
      out += String.fromCharCode(byte);
    }
  }
  out += ")";
  return out;
}

function truncateText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  return clean.slice(0, Math.max(1, maxChars - 1)).trimEnd() + "...";
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines = 2): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxCharsPerLine) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) {
    lines.push(cur);
  }
  if (lines.length === maxLines) {
    const joined = lines.join(" ");
    const full = words.join(" ");
    if (full.length > joined.length) {
      lines[maxLines - 1] = truncateText(lines[maxLines - 1], maxCharsPerLine);
    }
  }
  return lines;
}

function fmtAmount(val: number): string {
  return (
    new Intl.NumberFormat("fr-BE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
      .format(val)
      .replace(/[\u00a0\u202f]/g, " ") + " €"
  );
}

function asciiBytes(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export function buildTaxSummaryPdf(payload: TaxPdfPayload): Uint8Array {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN_X = 42;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;

  const pages: string[][] = [];
  let current: string[] = [];
  let y = PAGE_H - 46;

  const newPage = (isFirst: boolean) => {
    if (current.length > 0) pages.push(current);
    current = [];
    if (isFirst) {
      // En-tête graphique Ankora (bandeau ardoise + barre turquoise)
      current.push("0.055 0.075 0.11 rg");
      current.push(`0 ${PAGE_H - 108} ${PAGE_W} 108 re f`);
      current.push("0.078 0.722 0.651 rg");
      current.push(`0 ${PAGE_H - 112} ${PAGE_W} 4 re f`);

      // Titre principal
      current.push("1 1 1 rg");
      current.push(`BT /F2 20 Tf ${MARGIN_X} ${PAGE_H - 46} Td ${toWinAnsiPdfString("ANKORA")} Tj ET`);
      current.push("0.65 0.93 0.89 rg");
      current.push(
        `BT /F1 11 Tf ${MARGIN_X} ${PAGE_H - 66} Td ${toWinAnsiPdfString(
          `Récapitulatif fiscal Belgique — Préparation Tax-on-web (Revenus ${payload.year})`
        )} Tj ET`
      );

      const genDate = new Intl.DateTimeFormat("fr-BE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date());
      const subMeta = payload.userName
        ? `Titulaire : ${payload.userName}   •   Généré le ${genDate}`
        : `Généré le ${genDate}`;
      current.push("0.75 0.8 0.86 rg");
      current.push(
        `BT /F1 9 Tf ${MARGIN_X} ${PAGE_H - 86} Td ${toWinAnsiPdfString(subMeta)} Tj ET`
      );

      // Cartouche KPI total + économie directe estimée
      y = PAGE_H - 134;
      current.push("0.945 0.985 0.98 rg");
      current.push(`${MARGIN_X} ${y - 52} ${CONTENT_W} 52 re f`);
      current.push("0.078 0.722 0.651 RG 0.8 w");
      current.push(`${MARGIN_X} ${y - 52} ${CONTENT_W} 52 re S`);

      current.push("0.06 0.45 0.42 rg");
      current.push(
        `BT /F2 8.5 Tf ${MARGIN_X + 14} ${y - 17} Td ${toWinAnsiPdfString(
          `TOTAL SUIVI POUR LES REVENUS ${payload.year} (${payload.entries.length} PIÈCES)`
        )} Tj ET`
      );
      current.push("0.07 0.09 0.14 rg");
      current.push(
        `BT /F2 17 Tf ${MARGIN_X + 14} ${y - 39} Td ${toWinAnsiPdfString(
          fmtAmount(payload.grandTotal)
        )} Tj ET`
      );

      if (payload.estimatedSaving && payload.estimatedSaving > 0) {
        current.push("0.06 0.48 0.32 rg");
        current.push(
          `BT /F2 8.5 Tf ${MARGIN_X + 275} ${y - 17} Td ${toWinAnsiPdfString(
            "RÉDUCTION DIRECTE ESTIMÉE (INDICATIVE)"
          )} Tj ET`
        );
        current.push("0.05 0.42 0.28 rg");
        current.push(
          `BT /F2 15 Tf ${MARGIN_X + 275} ${y - 38} Td ${toWinAnsiPdfString(
            `~ ${fmtAmount(payload.estimatedSaving)}`
          )} Tj ET`
        );
      } else {
        current.push("0.35 0.4 0.48 rg");
        current.push(
          `BT /F1 8.5 Tf ${MARGIN_X + 275} ${y - 30} Td ${toWinAnsiPdfString(
            "Feuille de recopie prête pour MyMinfin / Tax-on-web"
          )} Tj ET`
        );
      }

      y -= 74;
    } else {
      // En-tête compact sur les pages suivantes
      current.push("0.055 0.075 0.11 rg");
      current.push(`0 ${PAGE_H - 44} ${PAGE_W} 44 re f`);
      current.push("0.078 0.722 0.651 rg");
      current.push(`0 ${PAGE_H - 46} ${PAGE_W} 2 re f`);
      current.push("1 1 1 rg");
      current.push(
        `BT /F2 10.5 Tf ${MARGIN_X} ${PAGE_H - 28} Td ${toWinAnsiPdfString(
          `Ankora — Récapitulatif fiscal Belgique (Revenus ${payload.year}) — Suite`
        )} Tj ET`
      );
      y = PAGE_H - 70;
    }
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < 56) {
      newPage(false);
    }
  };

  newPage(true);

  // SECTION 1 : Synthèse par rubrique Tax-on-web
  current.push("0.07 0.09 0.14 rg");
  current.push(
    `BT /F2 12 Tf ${MARGIN_X} ${y} Td ${toWinAnsiPdfString("1. Synthèse par rubrique Tax-on-web")} Tj ET`
  );
  y -= 18;

  // En-tête de tableau
  current.push("0.93 0.95 0.97 rg");
  current.push(`${MARGIN_X} ${y - 18} ${CONTENT_W} 18 re f`);
  current.push("0.25 0.3 0.38 rg");
  current.push(`BT /F2 8.5 Tf ${MARGIN_X + 8} ${y - 12} Td ${toWinAnsiPdfString("Rubrique fiscale")} Tj ET`);
  current.push(`BT /F2 8.5 Tf ${MARGIN_X + 235} ${y - 12} Td ${toWinAnsiPdfString("Code Tax-on-web")} Tj ET`);
  current.push(`BT /F2 8.5 Tf ${MARGIN_X + 365} ${y - 12} Td ${toWinAnsiPdfString("Pièces")} Tj ET`);
  current.push(`BT /F2 8.5 Tf ${MARGIN_X + 430} ${y - 12} Td ${toWinAnsiPdfString("Total EUR")} Tj ET`);
  y -= 20;

  for (const cat of payload.categories) {
    const rowH = cat.deductibleNote ? 30 : 20;
    ensureSpace(rowH + 6);

    current.push("0.88 0.9 0.93 RG 0.4 w");
    current.push(`${MARGIN_X} ${y - rowH} m ${MARGIN_X + CONTENT_W} ${y - rowH} l S`);

    current.push("0.1 0.12 0.16 rg");
    current.push(
      `BT /F2 9 Tf ${MARGIN_X + 8} ${y - 13} Td ${toWinAnsiPdfString(truncateText(cat.label, 38))} Tj ET`
    );
    current.push("0.05 0.48 0.44 rg");
    current.push(
      `BT /F1 8.5 Tf ${MARGIN_X + 235} ${y - 13} Td ${toWinAnsiPdfString(truncateText(cat.taxOnWebCode, 22))} Tj ET`
    );
    current.push("0.32 0.37 0.45 rg");
    current.push(
      `BT /F1 8.5 Tf ${MARGIN_X + 375} ${y - 13} Td ${toWinAnsiPdfString(String(cat.count))} Tj ET`
    );
    current.push("0.07 0.09 0.14 rg");
    current.push(
      `BT /F2 9 Tf ${MARGIN_X + 430} ${y - 13} Td ${toWinAnsiPdfString(fmtAmount(cat.total))} Tj ET`
    );

    if (cat.deductibleNote) {
      current.push("0.05 0.5 0.45 rg");
      current.push(
        `BT /F1 8 Tf ${MARGIN_X + 12} ${y - 25} Td ${toWinAnsiPdfString(truncateText(cat.deductibleNote, 94))} Tj ET`
      );
    }

    y -= rowH;
  }

  y -= 24;
  ensureSpace(64);

  // SECTION 2 : Détail chronologique des pièces
  current.push("0.07 0.09 0.14 rg");
  current.push(
    `BT /F2 12 Tf ${MARGIN_X} ${y} Td ${toWinAnsiPdfString(
      `2. Détail des pièces fiscales (${payload.entries.length})`
    )} Tj ET`
  );
  y -= 18;

  const drawDetailHeader = () => {
    current.push("0.93 0.95 0.97 rg");
    current.push(`${MARGIN_X} ${y - 18} ${CONTENT_W} 18 re f`);
    current.push("0.25 0.3 0.38 rg");
    current.push(`BT /F2 8.5 Tf ${MARGIN_X + 8} ${y - 12} Td ${toWinAnsiPdfString("Date")} Tj ET`);
    current.push(`BT /F2 8.5 Tf ${MARGIN_X + 74} ${y - 12} Td ${toWinAnsiPdfString("Libellé & justificatif")} Tj ET`);
    current.push(`BT /F2 8.5 Tf ${MARGIN_X + 305} ${y - 12} Td ${toWinAnsiPdfString("Rubrique")} Tj ET`);
    current.push(`BT /F2 8.5 Tf ${MARGIN_X + 430} ${y - 12} Td ${toWinAnsiPdfString("Montant")} Tj ET`);
    y -= 20;
  };

  if (payload.entries.length === 0) {
    current.push("0.4 0.45 0.52 rg");
    current.push(
      `BT /F1 9.5 Tf ${MARGIN_X} ${y - 12} Td ${toWinAnsiPdfString(
        `Aucune pièce fiscale enregistrée pour les revenus ${payload.year}.`
      )} Tj ET`
    );
  } else {
    drawDetailHeader();

    for (let idx = 0; idx < payload.entries.length; idx++) {
      const entry = payload.entries[idx];
      if (y - 22 < 56) {
        newPage(false);
        drawDetailHeader();
      }

      if (idx % 2 === 1) {
        current.push("0.975 0.98 0.99 rg");
        current.push(`${MARGIN_X} ${y - 19} ${CONTENT_W} 19 re f`);
      }

      const labelCombined = entry.receiptLabel
        ? `${entry.title} (${entry.receiptLabel})`
        : entry.title;

      current.push("0.32 0.37 0.45 rg");
      current.push(
        `BT /F1 8.5 Tf ${MARGIN_X + 8} ${y - 13} Td ${toWinAnsiPdfString(entry.occurred_on)} Tj ET`
      );
      current.push("0.1 0.12 0.16 rg");
      current.push(
        `BT /F1 8.5 Tf ${MARGIN_X + 74} ${y - 13} Td ${toWinAnsiPdfString(truncateText(labelCombined, 42))} Tj ET`
      );
      current.push("0.05 0.48 0.44 rg");
      current.push(
        `BT /F1 8 Tf ${MARGIN_X + 305} ${y - 13} Td ${toWinAnsiPdfString(truncateText(entry.categoryLabel, 22))} Tj ET`
      );
      current.push("0.07 0.09 0.14 rg");
      current.push(
        `BT /F2 8.5 Tf ${MARGIN_X + 430} ${y - 13} Td ${toWinAnsiPdfString(fmtAmount(entry.amount))} Tj ET`
      );

      y -= 19;
    }
  }

  // SECTION 3 : Check-list comptable avant validation sur MyMinfin (Tax-on-web)
  y -= 20;
  ensureSpace(92);
  current.push("0.96 0.975 0.985 rg");
  current.push(`${MARGIN_X} ${y - 80} ${CONTENT_W} 80 re f`);
  current.push("0.82 0.87 0.92 RG 0.6 w");
  current.push(`${MARGIN_X} ${y - 80} ${CONTENT_W} 80 re S`);
  current.push("0.07 0.09 0.14 rg");
  current.push(
    `BT /F2 9.5 Tf ${MARGIN_X + 12} ${y - 16} Td ${toWinAnsiPdfString(
      "3. Check-list comptable avant validation sur MyMinfin (Tax-on-web)"
    )} Tj ET`
  );
  current.push("0.28 0.34 0.42 rg");
  const checklistLines = [
    "• Vérifiez vos fiches officielles sur MyMinfin : 281.10 (salaires), 281.60 (épargne-pension/crédit), 281.61 (assurance-vie), 281.86 (garde).",
    "• Calendrier SPF Belgique : 30 juin (papier) · 15 juillet (Tax-on-web, 19 juil. en 2026) · 16 oct. (revenus spécifiques, 16 nov. en 2026).",
    "• Simulez toujours le calcul final via Tax-Calc sur MyMinfin avant de signer avec Itsme ou votre carte eID.",
    "• Rappel réformes : assurance protection juridique, borne de recharge domicile et titres-services Flandre ne sont plus déductibles.",
  ];
  let cy = y - 31;
  for (const line of checklistLines) {
    current.push(
      `BT /F1 7.8 Tf ${MARGIN_X + 12} ${cy} Td ${toWinAnsiPdfString(line)} Tj ET`
    );
    cy -= 13;
  }

  pages.push(current);

  // Pied de page sur chaque page
  const totalPages = pages.length;
  for (let p = 0; p < totalPages; p++) {
    const cmds = pages[p];
    cmds.push("0.85 0.88 0.92 RG 0.5 w");
    cmds.push(`${MARGIN_X} 38 m ${MARGIN_X + CONTENT_W} 38 l S`);
    cmds.push("0.45 0.5 0.57 rg");
    cmds.push(
      `BT /F1 8 Tf ${MARGIN_X} 24 Td ${toWinAnsiPdfString(
        "Ankora (ankora.be) — Document personnel d'aide à la déclaration Tax-on-web · Ne constitue pas un avis fiscal officiel."
      )} Tj ET`
    );
    cmds.push(
      `BT /F2 8 Tf ${MARGIN_X + CONTENT_W - 44} 24 Td ${toWinAnsiPdfString(
        `Page ${p + 1}/${totalPages}`
      )} Tj ET`
    );
  }

  // Assemblage des objets PDF 1.4 avec table xref exacte à l'octet près
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Font Helvetica, Obj 4: Font Helvetica-Bold
  // Obj 5+: paires (Page, ContentStream)
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  // Placeholder slots for 1..4
  objects.push(""); // 1 Catalog
  objects.push(""); // 2 Pages
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"); // 3
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"); // 4

  for (const cmds of pages) {
    const streamBody = cmds.join("\n") + "\n";
    const pageId = objects.length + 1;
    const contentId = objects.length + 2;
    pageObjIds.push(pageId);

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    objects.push(`<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream`);
  }

  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>`;

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = asciiBytes(s);
    chunks.push(b);
    cursor += b.length;
  };

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  for (let i = 0; i < objects.length; i++) {
    offsets.push(cursor);
    pushStr(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const finalBuf = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    finalBuf.set(c, pos);
    pos += c.length;
  }
  return finalBuf;
}

export interface TaxCorrectionRowPdf {
  code: string;
  taxOnWebCode: string;
  label: string;
  beforeAmount: number;
  afterAmount: number;
  action: "AJOUTER" | "MODIFIER" | "CONFORME" | "AUCUNE";
  note?: string | null;
}

export interface TaxCorrectionPdfDiagnostic {
  totalGrossIncome: number;
  withholdingTax: number;
  withholdingRatePct: number | null;
  estimatedIppTotal: number | null;
  finalBalanceAmount: number | null;
  finalBalanceDirection: "to_pay" | "refund" | "neutral" | null;
  municipalRatePct: number | null;
  municipalTaxAmount: number | null;
  csssAmount: number | null;
  checks: { label: string; status: "ok" | "warning" | "info"; detail: string }[];
  whyReasons: string[];
  actionTips: string[];
}

export interface TaxCorrectionPdfRectification {
  badge: string;
  explanation: string;
}

export interface TaxCorrectionPdfMultiYearRow {
  incomeYear: number;
  totalGrossIncome: number | null;
  withholdingTax: number | null;
  withholdingRatePct: number | null;
  totalDeductions: number;
  finalBalanceAmount: number | null;
  finalBalanceDirection: "to_pay" | "refund" | "neutral" | null;
}

export interface TaxCorrectionPdfPayload {
  year: number;
  userName?: string;
  sourceFileName?: string;
  rows: TaxCorrectionRowPdf[];
  diagnostic?: TaxCorrectionPdfDiagnostic | null;
  rectification?: TaxCorrectionPdfRectification | null;
  multiYearRows?: TaxCorrectionPdfMultiYearRow[];
  multiYearAnomalies?: { label: string; message: string; badge: string }[];
}

/**
 * Génère le « Dossier d'Audit & Contestation SPF Finances » A4 multi-pages :
 * synthèse AER, tableau Avant/Après, diagnostic comptable complet, évolution multi-années,
 * base légale CIR 92 et modèle de réclamation prêt à déposer sur MyMinfin.
 */
export function buildTaxCorrectionPdf(payload: TaxCorrectionPdfPayload): Uint8Array {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN_X = 42;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;

  const activeRows = payload.rows.filter(
    (r) => r.beforeAmount > 0 || r.afterAmount > 0 || r.action === "AJOUTER" || r.action === "MODIFIER"
  );
  const addedCount = activeRows.filter((r) => r.action === "AJOUTER").length;
  const modifiedCount = activeRows.filter((r) => r.action === "MODIFIER").length;
  const okCount = activeRows.filter((r) => r.action === "CONFORME").length;

  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = PAGE_H - 46;

  const genDate = new Intl.DateTimeFormat("fr-BE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());

  const newPage = (isFirst: boolean) => {
    if (cmds.length > 0) pages.push(cmds);
    cmds = [];
    if (isFirst) {
      cmds.push("0.055 0.075 0.11 rg");
      cmds.push(`0 ${PAGE_H - 110} ${PAGE_W} 110 re f`);
      cmds.push("0.078 0.722 0.651 rg");
      cmds.push(`0 ${PAGE_H - 114} ${PAGE_W} 4 re f`);

      cmds.push("1 1 1 rg");
      cmds.push(
        `BT /F2 17.5 Tf ${MARGIN_X} ${PAGE_H - 43} Td ${toWinAnsiPdfString(
          "ANKORA — DOSSIER D'AUDIT & CONTESTATION SPF"
        )} Tj ET`
      );
      cmds.push("0.65 0.93 0.89 rg");
      cmds.push(
        `BT /F1 10.5 Tf ${MARGIN_X} ${PAGE_H - 64} Td ${toWinAnsiPdfString(
          `Audit fiscal belge & pièces justificatives (Revenus ${payload.year} / Exercice ${payload.year + 1})`
        )} Tj ET`
      );

      const metaText = [
        payload.userName ? `Titulaire : ${payload.userName}` : null,
        payload.sourceFileName ? `Source : ${truncateText(payload.sourceFileName, 58)}` : null,
        `Le ${genDate}`,
      ]
        .filter(Boolean)
        .join("  •  ");
      cmds.push("0.75 0.8 0.86 rg");
      cmds.push(`BT /F1 8.6 Tf ${MARGIN_X} ${PAGE_H - 86} Td ${toWinAnsiPdfString(metaText)} Tj ET`);

      y = PAGE_H - 130;
    } else {
      cmds.push("0.055 0.075 0.11 rg");
      cmds.push(`0 ${PAGE_H - 44} ${PAGE_W} 44 re f`);
      cmds.push("0.078 0.722 0.651 rg");
      cmds.push(`0 ${PAGE_H - 46} ${PAGE_W} 2 re f`);
      cmds.push("1 1 1 rg");
      cmds.push(
        `BT /F2 10.5 Tf ${MARGIN_X} ${PAGE_H - 28} Td ${toWinAnsiPdfString(
          `Ankora — Dossier d'audit & contestation SPF (Revenus ${payload.year} / Ex. ${payload.year + 1}) — Suite`
        )} Tj ET`
      );
      y = PAGE_H - 68;
    }
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < 54) {
      newPage(false);
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(34);
    cmds.push("0.07 0.09 0.14 rg");
    cmds.push(`BT /F2 11.5 Tf ${MARGIN_X} ${y} Td ${toWinAnsiPdfString(title)} Tj ET`);
    cmds.push("0.078 0.722 0.651 RG 1.1 w");
    cmds.push(`${MARGIN_X} ${y - 5} m ${MARGIN_X + 74} ${y - 5} l S`);
    y -= 20;
  };

  newPage(true);

  // Cartouche synthèse + KPIs AER
  const diag = payload.diagnostic ?? null;
  const hasKpis =
    diag &&
    (diag.totalGrossIncome > 0 ||
      diag.withholdingTax > 0 ||
      diag.estimatedIppTotal !== null ||
      diag.finalBalanceAmount !== null);
  const summaryBoxH = hasKpis ? 82 : 44;

  cmds.push("0.945 0.985 0.98 rg");
  cmds.push(`${MARGIN_X} ${y - summaryBoxH} ${CONTENT_W} ${summaryBoxH} re f`);
  cmds.push("0.078 0.722 0.651 RG 0.8 w");
  cmds.push(`${MARGIN_X} ${y - summaryBoxH} ${CONTENT_W} ${summaryBoxH} re S`);

  cmds.push("0.06 0.45 0.42 rg");
  cmds.push(
    `BT /F2 8.5 Tf ${MARGIN_X + 12} ${y - 16} Td ${toWinAnsiPdfString(
      `SYNTHÈSE DE L'AUDIT MYMINFIN${payload.rectification ? `  •  ${payload.rectification.badge.toUpperCase()}` : ""}`
    )} Tj ET`
  );
  cmds.push("0.07 0.09 0.14 rg");
  cmds.push(
    `BT /F2 10.5 Tf ${MARGIN_X + 12} ${y - 33} Td ${toWinAnsiPdfString(
      `${addedCount} oubli(s) à ajouter   •   ${modifiedCount} montant(s) à corriger   •   ${okCount} rubrique(s) conforme(s)`
    )} Tj ET`
  );

  if (hasKpis && diag) {
    cmds.push("0.82 0.9 0.89 RG 0.5 w");
    cmds.push(`${MARGIN_X + 12} ${y - 43} m ${MARGIN_X + CONTENT_W - 12} ${y - 43} l S`);
    const kpiCols = [
      {
        label: "Revenus bruts lus",
        val: diag.totalGrossIncome > 0 ? fmtAmount(diag.totalGrossIncome) : "Non détecté",
      },
      {
        label: "Précompte retenu",
        val:
          diag.withholdingTax > 0
            ? `${fmtAmount(diag.withholdingTax)}${diag.withholdingRatePct !== null ? ` (${diag.withholdingRatePct}%)` : ""}`
            : "Non détecté",
      },
      {
        label: "Barème IPP estimé",
        val: diag.estimatedIppTotal !== null ? fmtAmount(diag.estimatedIppTotal) : "—",
      },
      {
        label: "Solde AER lu",
        val:
          diag.finalBalanceAmount !== null
            ? `${diag.finalBalanceDirection === "to_pay" ? "À payer " : "Remb. "}${fmtAmount(diag.finalBalanceAmount)}`
            : "Non détecté",
      },
    ];
    const colW = (CONTENT_W - 24) / 4;
    kpiCols.forEach((k, idx) => {
      const kx = MARGIN_X + 12 + idx * colW;
      cmds.push("0.35 0.42 0.48 rg");
      cmds.push(`BT /F1 7.5 Tf ${kx} ${y - 56} Td ${toWinAnsiPdfString(k.label)} Tj ET`);
      cmds.push("0.07 0.09 0.14 rg");
      cmds.push(`BT /F2 9 Tf ${kx} ${y - 70} Td ${toWinAnsiPdfString(truncateText(k.val, 22))} Tj ET`);
    });
  }

  y -= summaryBoxH + 20;

  // SECTION 1 : Tableau comparatif Avant / Après
  drawSectionTitle("1. Tableau comparatif Avant (MyMinfin) / Après (Version corrigée)");

  cmds.push("0.93 0.95 0.97 rg");
  cmds.push(`${MARGIN_X} ${y - 20} ${CONTENT_W} 20 re f`);
  cmds.push("0.25 0.3 0.38 rg");
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 8} ${y - 13} Td ${toWinAnsiPdfString("Code")} Tj ET`);
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 58} ${y - 13} Td ${toWinAnsiPdfString("Rubrique fiscale")} Tj ET`);
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 255} ${y - 13} Td ${toWinAnsiPdfString("MyMinfin (Avant)")} Tj ET`);
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 345} ${y - 13} Td ${toWinAnsiPdfString("Corrigé (Après)")} Tj ET`);
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 440} ${y - 13} Td ${toWinAnsiPdfString("Action")} Tj ET`);
  y -= 22;

  if (activeRows.length === 0) {
    cmds.push("0.35 0.4 0.48 rg");
    cmds.push(
      `BT /F1 8.5 Tf ${MARGIN_X + 8} ${y - 14} Td ${toWinAnsiPdfString(
        "Aucune rubrique de déduction détectée dans le document ou encodée dans Ankora pour cette année."
      )} Tj ET`
    );
    y -= 28;
  } else {
    for (const row of activeRows) {
      const noteLines = row.note ? wrapTextLines(row.note, 96, 3) : [];
      const rowH = noteLines.length > 0 ? 22 + noteLines.length * 10 + 4 : 22;
      ensureSpace(rowH + 8);

      if (row.action === "AJOUTER") {
        cmds.push("0.995 0.95 0.95 rg");
        cmds.push(`${MARGIN_X} ${y - rowH} ${CONTENT_W} ${rowH} re f`);
      } else if (row.action === "MODIFIER") {
        cmds.push("0.995 0.98 0.93 rg");
        cmds.push(`${MARGIN_X} ${y - rowH} ${CONTENT_W} ${rowH} re f`);
      }

      cmds.push("0.88 0.9 0.93 RG 0.4 w");
      cmds.push(`${MARGIN_X} ${y - rowH} m ${MARGIN_X + CONTENT_W} ${y - rowH} l S`);

      cmds.push("0.05 0.48 0.44 rg");
      cmds.push(`BT /F2 9 Tf ${MARGIN_X + 8} ${y - 14} Td ${toWinAnsiPdfString(row.code)} Tj ET`);

      cmds.push("0.08 0.1 0.15 rg");
      cmds.push(
        `BT /F2 8.8 Tf ${MARGIN_X + 58} ${y - 14} Td ${toWinAnsiPdfString(truncateText(row.label, 31))} Tj ET`
      );

      cmds.push("0.38 0.43 0.5 rg");
      cmds.push(
        `BT /F1 8.8 Tf ${MARGIN_X + 255} ${y - 14} Td ${toWinAnsiPdfString(fmtAmount(row.beforeAmount))} Tj ET`
      );

      cmds.push("0.07 0.09 0.14 rg");
      cmds.push(
        `BT /F2 9 Tf ${MARGIN_X + 345} ${y - 14} Td ${toWinAnsiPdfString(fmtAmount(row.afterAmount))} Tj ET`
      );

      if (row.action === "AJOUTER") {
        cmds.push("0.78 0.15 0.15 rg");
      } else if (row.action === "MODIFIER") {
        cmds.push("0.72 0.42 0.05 rg");
      } else {
        cmds.push("0.08 0.52 0.32 rg");
      }
      cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 440} ${y - 14} Td ${toWinAnsiPdfString(row.action)} Tj ET`);

      if (noteLines.length > 0) {
        cmds.push("0.35 0.4 0.48 rg");
        noteLines.forEach((line, idx) => {
          cmds.push(
            `BT /F1 7.6 Tf ${MARGIN_X + 58} ${y - 26 - idx * 10} Td ${toWinAnsiPdfString(line)} Tj ET`
          );
        });
      }

      y -= rowH;
    }
  }

  y -= 18;

  // SECTION 2 : Diagnostic façon comptable belge
  if (diag) {
    drawSectionTitle("2. Diagnostic façon comptable belge — Ce qui a été vérifié");

    // 2a. Explication des causes du solde
    if (diag.whyReasons.length > 0) {
      ensureSpace(44);
      cmds.push("0.07 0.09 0.14 rg");
      cmds.push(
        `BT /F2 9.2 Tf ${MARGIN_X} ${y} Td ${toWinAnsiPdfString("Analyse des causes du solde (à payer / à récupérer) :")} Tj ET`
      );
      y -= 14;
      for (const reason of diag.whyReasons) {
        const lines = wrapTextLines(`• ${reason}`, 106, 4);
        ensureSpace(lines.length * 11 + 6);
        cmds.push("0.22 0.27 0.34 rg");
        for (const l of lines) {
          cmds.push(`BT /F1 8.2 Tf ${MARGIN_X + 4} ${y} Td ${toWinAnsiPdfString(l)} Tj ET`);
          y -= 11;
        }
        y -= 3;
      }
      y -= 6;
    }

    // 2b. Check-list transparente des contrôles exécutés
    if (diag.checks.length > 0) {
      ensureSpace(34);
      cmds.push("0.07 0.09 0.14 rg");
      cmds.push(
        `BT /F2 9.2 Tf ${MARGIN_X} ${y} Td ${toWinAnsiPdfString(`Check-list des ${diag.checks.length} points contrôlés :`)} Tj ET`
      );
      y -= 14;
      for (const chk of diag.checks) {
        const detailLines = wrapTextLines(chk.detail, 98, 3);
        const h = 13 + detailLines.length * 10 + 6;
        ensureSpace(h + 4);
        const tag = chk.status === "ok" ? "[OK]" : chk.status === "warning" ? "[VIGILANCE]" : "[INFO]";
        if (chk.status === "ok") cmds.push("0.08 0.52 0.32 rg");
        else if (chk.status === "warning") cmds.push("0.72 0.42 0.05 rg");
        else cmds.push("0.15 0.42 0.72 rg");
        cmds.push(`BT /F2 8 Tf ${MARGIN_X + 4} ${y} Td ${toWinAnsiPdfString(tag)} Tj ET`);
        cmds.push("0.08 0.1 0.15 rg");
        cmds.push(`BT /F2 8.4 Tf ${MARGIN_X + 62} ${y} Td ${toWinAnsiPdfString(chk.label)} Tj ET`);
        y -= 11;
        cmds.push("0.32 0.37 0.45 rg");
        for (const dl of detailLines) {
          cmds.push(`BT /F1 7.8 Tf ${MARGIN_X + 62} ${y} Td ${toWinAnsiPdfString(dl)} Tj ET`);
          y -= 10;
        }
        y -= 5;
      }
    }

    // 2c. Pistes d'action
    if (diag.actionTips.length > 0) {
      ensureSpace(36);
      cmds.push("0.06 0.45 0.32 rg");
      cmds.push(
        `BT /F2 9.2 Tf ${MARGIN_X} ${y} Td ${toWinAnsiPdfString("Pistes légales pour alléger ou anticiper la prochaine déclaration :")} Tj ET`
      );
      y -= 13;
      for (const tip of diag.actionTips) {
        const lines = wrapTextLines(`• ${tip}`, 106, 3);
        ensureSpace(lines.length * 11 + 4);
        cmds.push("0.22 0.27 0.34 rg");
        for (const l of lines) {
          cmds.push(`BT /F1 8 Tf ${MARGIN_X + 4} ${y} Td ${toWinAnsiPdfString(l)} Tj ET`);
          y -= 10.5;
        }
        y -= 2;
      }
      y -= 10;
    }
  }

  // SECTION 3 : Comparaison multi-années (si ≥ 2 PDF comparés)
  const multiRows = payload.multiYearRows ?? [];
  if (multiRows.length >= 2) {
    drawSectionTitle(`3. Évolution multi-années (${multiRows.length} déclarations comparées)`);
    ensureSpace(24 + multiRows.length * 20 + 20);

    cmds.push("0.93 0.95 0.97 rg");
    cmds.push(`${MARGIN_X} ${y - 18} ${CONTENT_W} 18 re f`);
    cmds.push("0.25 0.3 0.38 rg");
    cmds.push(`BT /F2 8 Tf ${MARGIN_X + 8} ${y - 12} Td ${toWinAnsiPdfString("Revenus")} Tj ET`);
    cmds.push(`BT /F2 8 Tf ${MARGIN_X + 80} ${y - 12} Td ${toWinAnsiPdfString("Brut détecté")} Tj ET`);
    cmds.push(`BT /F2 8 Tf ${MARGIN_X + 190} ${y - 12} Td ${toWinAnsiPdfString("Précompte retenu")} Tj ET`);
    cmds.push(`BT /F2 8 Tf ${MARGIN_X + 320} ${y - 12} Td ${toWinAnsiPdfString("Déductions")} Tj ET`);
    cmds.push(`BT /F2 8 Tf ${MARGIN_X + 410} ${y - 12} Td ${toWinAnsiPdfString("Solde AER")} Tj ET`);
    y -= 20;

    for (const mr of multiRows) {
      ensureSpace(22);
      cmds.push("0.88 0.9 0.93 RG 0.4 w");
      cmds.push(`${MARGIN_X} ${y - 18} m ${MARGIN_X + CONTENT_W} ${y - 18} l S`);
      cmds.push("0.08 0.1 0.15 rg");
      cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 8} ${y - 12} Td ${toWinAnsiPdfString(String(mr.incomeYear))} Tj ET`);
      cmds.push("0.28 0.33 0.4 rg");
      cmds.push(
        `BT /F1 8.3 Tf ${MARGIN_X + 80} ${y - 12} Td ${toWinAnsiPdfString(
          mr.totalGrossIncome ? fmtAmount(mr.totalGrossIncome) : "—"
        )} Tj ET`
      );
      cmds.push(
        `BT /F1 8.3 Tf ${MARGIN_X + 190} ${y - 12} Td ${toWinAnsiPdfString(
          mr.withholdingTax !== null
            ? `${fmtAmount(mr.withholdingTax)}${mr.withholdingRatePct !== null ? ` (${mr.withholdingRatePct}%)` : ""}`
            : "—"
        )} Tj ET`
      );
      cmds.push(
        `BT /F1 8.3 Tf ${MARGIN_X + 320} ${y - 12} Td ${toWinAnsiPdfString(fmtAmount(mr.totalDeductions))} Tj ET`
      );
      if (mr.finalBalanceDirection === "to_pay") cmds.push("0.78 0.15 0.15 rg");
      else if (mr.finalBalanceDirection === "refund") cmds.push("0.08 0.52 0.32 rg");
      else cmds.push("0.35 0.4 0.48 rg");
      cmds.push(
        `BT /F2 8.3 Tf ${MARGIN_X + 410} ${y - 12} Td ${toWinAnsiPdfString(
          mr.finalBalanceAmount !== null
            ? `${mr.finalBalanceDirection === "to_pay" ? "À payer " : "Remb. "}${fmtAmount(mr.finalBalanceAmount)}`
            : "—"
        )} Tj ET`
      );
      y -= 18;
    }

    if (payload.multiYearAnomalies && payload.multiYearAnomalies.length > 0) {
      y -= 8;
      for (const an of payload.multiYearAnomalies) {
        const lines = wrapTextLines(`• ${an.label} (${an.badge}) : ${an.message}`, 104, 3);
        ensureSpace(lines.length * 10.5 + 4);
        cmds.push("0.72 0.42 0.05 rg");
        for (const l of lines) {
          cmds.push(`BT /F1 8 Tf ${MARGIN_X + 4} ${y} Td ${toWinAnsiPdfString(l)} Tj ET`);
          y -= 10.5;
        }
      }
    }
    y -= 14;
  }

  // SECTION 4 : Dossier de contestation / réclamation SPF Finances (CIR 92)
  const nextSecNum = multiRows.length >= 2 ? 4 : 3;
  drawSectionTitle(`${nextSecNum}. Procédure de contestation / réclamation SPF Finances (CIR 92)`);

  // 4a. Base légale & étapes MyMinfin
  const legalLines = [
    payload.rectification
      ? `Recevabilité : ${payload.rectification.badge} — ${payload.rectification.explanation}`
      : "Délais belges : 1 an (+ 3 jours ouvrables) à dater de l'envoi de l'AER pour une réclamation (art. 371 CIR 92), ou jusqu'à 5 ans pour un dégrèvement d'office en cas d'erreur matérielle ou double emploi (art. 376 CIR 92).",
    "1. Connecte-toi sur MyMinfin (itsme / eID) → « Mes interactions » → « Introduire une réclamation » (ou « Modifier ma proposition » si ta PDS est encore ouverte).",
    "2. Sélectionne l'exercice d'imposition concerné (ex. " +
      `${payload.year + 1} pour les revenus ${payload.year}), indique l'article de rôle figurant en haut à droite de ton AER, et joins tes justificatifs PDF (fiches 281.10 / 281.12, extraits bancaires, attestations).`,
    "3. Conseil pratique : même en cas de réclamation, demande au SPF (ou via MyMinfin) un sursis/plan d'apurement sur la partie contestée afin d'éviter des intérêts de retard ou poursuites.",
  ];

  const wrappedLegal: string[] = [];
  for (const item of legalLines) {
    wrappedLegal.push(...wrapTextLines(item, 102, 4));
  }
  const legalBoxH = wrappedLegal.length * 11 + 22;
  ensureSpace(legalBoxH + 14);
  cmds.push("0.96 0.975 0.985 rg");
  cmds.push(`${MARGIN_X} ${y - legalBoxH} ${CONTENT_W} ${legalBoxH} re f`);
  cmds.push("0.82 0.87 0.92 RG 0.6 w");
  cmds.push(`${MARGIN_X} ${y - legalBoxH} ${CONTENT_W} ${legalBoxH} re S`);
  let ly = y - 15;
  cmds.push("0.22 0.28 0.36 rg");
  for (const l of wrappedLegal) {
    cmds.push(`BT /F1 8 Tf ${MARGIN_X + 10} ${ly} Td ${toWinAnsiPdfString(l)} Tj ET`);
    ly -= 11;
  }
  y -= legalBoxH + 14;

  // 4b. Modèle de texte de réclamation prêt à copier-coller sur MyMinfin
  const actionableCodes = activeRows.filter((r) => r.action === "AJOUTER" || r.action === "MODIFIER");
  const modelBody =
    actionableCodes.length > 0
      ? `Objet : Réclamation / demande de rectification — Exercice d'imposition ${payload.year + 1} (revenus ${payload.year}). Madame, Monsieur, je sollicite la rectification de mon Avertissement-Extrait de Rôle pour les codes suivants appuyés par pièces justificatives : ${actionableCodes
          .map((r) => `code ${r.code} (${r.label}) : ${fmtAmount(r.afterAmount)} au lieu de ${fmtAmount(r.beforeAmount)}`)
          .join(" ; ")}. Je reste à votre disposition pour toute pièce complémentaire.`
      : `Objet : Demande de vérification / réclamation — Exercice d'imposition ${payload.year + 1} (revenus ${payload.year}). Madame, Monsieur, suite à la réception de mon Avertissement-Extrait de Rôle (article de rôle : [à compléter]), je vous prie de bien vouloir vérifier le calcul de l'imposition (concordance des fiches 281.10 / 281.12, précompte professionnel retenu code 1286/1287 et déductions applicables) et de me communiquer le détail justificatif du solde réclamé.`;

  const modelLines = wrapTextLines(modelBody, 100, 7);
  const modelBoxH = 26 + modelLines.length * 11 + 10;
  ensureSpace(modelBoxH + 10);
  cmds.push("0.99 0.985 0.955 rg");
  cmds.push(`${MARGIN_X} ${y - modelBoxH} ${CONTENT_W} ${modelBoxH} re f`);
  cmds.push("0.82 0.72 0.45 RG 0.7 w");
  cmds.push(`${MARGIN_X} ${y - modelBoxH} ${CONTENT_W} ${modelBoxH} re S`);
  cmds.push("0.52 0.36 0.06 rg");
  cmds.push(
    `BT /F2 8.6 Tf ${MARGIN_X + 10} ${y - 15} Td ${toWinAnsiPdfString(
      "Modèle de texte de réclamation (prêt à copier dans MyMinfin → Mes interactions) :"
    )} Tj ET`
  );
  cmds.push("0.22 0.25 0.3 rg");
  let my = y - 29;
  for (const ml of modelLines) {
    cmds.push(`BT /F1 8 Tf ${MARGIN_X + 10} ${my} Td ${toWinAnsiPdfString(ml)} Tj ET`);
    my -= 11;
  }
  y -= modelBoxH + 8;

  pages.push(cmds);

  // Pied de page numéroté sur chaque page
  const totalPages = pages.length;
  for (let p = 0; p < totalPages; p++) {
    const pCmds = pages[p];
    pCmds.push("0.85 0.88 0.92 RG 0.5 w");
    pCmds.push(`${MARGIN_X} 38 m ${MARGIN_X + CONTENT_W} 38 l S`);
    pCmds.push("0.45 0.5 0.57 rg");
    pCmds.push(
      `BT /F1 7.8 Tf ${MARGIN_X} 24 Td ${toWinAnsiPdfString(
        "Ankora (ankora.be) — Dossier personnel d'audit fiscal belge (indicatif) · Vérifie toujours le calcul final sur MyMinfin."
      )} Tj ET`
    );
    pCmds.push(
      `BT /F2 8 Tf ${MARGIN_X + CONTENT_W - 46} 24 Td ${toWinAnsiPdfString(
        `Page ${p + 1}/${totalPages}`
      )} Tj ET`
    );
  }

  // Assemblage multi-pages PDF 1.4
  const objects: string[] = [];
  const pageObjIds: number[] = [];
  objects.push(""); // 1 Catalog
  objects.push(""); // 2 Pages
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"); // 3
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"); // 4

  for (const pCmds of pages) {
    const streamBody = pCmds.join("\n") + "\n";
    const pageId = objects.length + 1;
    const contentId = objects.length + 2;
    pageObjIds.push(pageId);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    objects.push(`<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream`);
  }

  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>`;

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;
  const pushStr = (s: string) => {
    const b = asciiBytes(s);
    chunks.push(b);
    cursor += b.length;
  };
  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  for (let i = 0; i < objects.length; i++) {
    offsets.push(cursor);
    pushStr(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }
  const xrefOffset = cursor;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const finalBuf = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    finalBuf.set(c, pos);
    pos += c.length;
  }
  return finalBuf;
}
