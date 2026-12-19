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

export interface TaxCorrectionPdfPayload {
  year: number;
  userName?: string;
  sourceFileName?: string;
  rows: TaxCorrectionRowPdf[];
}

/**
 * Génère la « Feuille de correction Tax-on-web » A4 (Avant MyMinfin -> Après Corrigé + Action)
 * prête à être recopiée ligne par ligne dans MyMinfin ou transmise à un comptable.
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

  const cmds: string[] = [];
  // En-tête graphique Ankora
  cmds.push("0.055 0.075 0.11 rg");
  cmds.push(`0 ${PAGE_H - 110} ${PAGE_W} 110 re f`);
  cmds.push("0.078 0.722 0.651 rg");
  cmds.push(`0 ${PAGE_H - 114} ${PAGE_W} 4 re f`);

  cmds.push("1 1 1 rg");
  cmds.push(
    `BT /F2 19 Tf ${MARGIN_X} ${PAGE_H - 44} Td ${toWinAnsiPdfString(
      "ANKORA — FEUILLE DE CORRECTION TAX-ON-WEB"
    )} Tj ET`
  );
  cmds.push("0.65 0.93 0.89 rg");
  cmds.push(
    `BT /F1 11 Tf ${MARGIN_X} ${PAGE_H - 65} Td ${toWinAnsiPdfString(
      `Audit & version corrigée de ta déclaration belge (Revenus ${payload.year} / Exercice ${payload.year + 1})`
    )} Tj ET`
  );

  const genDate = new Intl.DateTimeFormat("fr-BE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
  const metaText = [
    payload.userName ? `Titulaire : ${payload.userName}` : null,
    payload.sourceFileName ? `Source auditée : ${truncateText(payload.sourceFileName, 62)}` : null,
    `Le ${genDate}`,
  ]
    .filter(Boolean)
    .join("  •  ");
  cmds.push("0.75 0.8 0.86 rg");
  cmds.push(`BT /F1 8.8 Tf ${MARGIN_X} ${PAGE_H - 86} Td ${toWinAnsiPdfString(metaText)} Tj ET`);

  // Cartouche résumé des corrections
  let y = PAGE_H - 134;
  cmds.push("0.945 0.985 0.98 rg");
  cmds.push(`${MARGIN_X} ${y - 44} ${CONTENT_W} 44 re f`);
  cmds.push("0.078 0.722 0.651 RG 0.8 w");
  cmds.push(`${MARGIN_X} ${y - 44} ${CONTENT_W} 44 re S`);

  cmds.push("0.06 0.45 0.42 rg");
  cmds.push(
    `BT /F2 9 Tf ${MARGIN_X + 14} ${y - 17} Td ${toWinAnsiPdfString("SYNTHÈSE DE L'AUDIT MYMINFIN")} Tj ET`
  );
  cmds.push("0.07 0.09 0.14 rg");
  cmds.push(
    `BT /F2 11 Tf ${MARGIN_X + 14} ${y - 35} Td ${toWinAnsiPdfString(
      `${addedCount} oubli(s) à ajouter   •   ${modifiedCount} montant(s) à corriger   •   ${okCount} rubrique(s) conforme(s)`
    )} Tj ET`
  );

  y -= 68;

  // Titre du tableau comparatif
  cmds.push("0.07 0.09 0.14 rg");
  cmds.push(
    `BT /F2 12 Tf ${MARGIN_X} ${y} Td ${toWinAnsiPdfString(
      "Tableau comparatif Avant (MyMinfin) / Après (Version corrigée)"
    )} Tj ET`
  );
  y -= 18;

  // En-tête du tableau
  cmds.push("0.93 0.95 0.97 rg");
  cmds.push(`${MARGIN_X} ${y - 20} ${CONTENT_W} 20 re f`);
  cmds.push("0.25 0.3 0.38 rg");
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 8} ${y - 13} Td ${toWinAnsiPdfString("Code")} Tj ET`);
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 58} ${y - 13} Td ${toWinAnsiPdfString("Rubrique fiscale")} Tj ET`);
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 255} ${y - 13} Td ${toWinAnsiPdfString("MyMinfin (Avant)")} Tj ET`);
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 345} ${y - 13} Td ${toWinAnsiPdfString("Corrigé (Après)")} Tj ET`);
  cmds.push(`BT /F2 8.5 Tf ${MARGIN_X + 440} ${y - 13} Td ${toWinAnsiPdfString("Action")} Tj ET`);
  y -= 22;

  for (const row of activeRows) {
    const noteLines = row.note ? wrapTextLines(row.note, 96, 2) : [];
    const rowH = noteLines.length === 2 ? 44 : noteLines.length === 1 ? 34 : 22;
    if (y - rowH < 130) break;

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
          `BT /F1 7.6 Tf ${MARGIN_X + 58} ${y - 27 - idx * 10} Td ${toWinAnsiPdfString(line)} Tj ET`
        );
      });
    }

    y -= rowH;
  }

  // Bloc mode d'emploi pas à pas pour MyMinfin (tutoiement cohérent)
  y -= 24;
  if (y > 140) {
    cmds.push("0.96 0.975 0.985 rg");
    cmds.push(`${MARGIN_X} ${y - 78} ${CONTENT_W} 78 re f`);
    cmds.push("0.82 0.87 0.92 RG 0.6 w");
    cmds.push(`${MARGIN_X} ${y - 78} ${CONTENT_W} 78 re S`);
    cmds.push("0.07 0.09 0.14 rg");
    cmds.push(
      `BT /F2 9.5 Tf ${MARGIN_X + 12} ${y - 16} Td ${toWinAnsiPdfString(
        "Comment reporter cette version corrigée sur MyMinfin (Tax-on-web) :"
      )} Tj ET`
    );
    cmds.push("0.28 0.34 0.42 rg");
    const steps = [
      "1. Connecte-toi sur MyMinfin (itsme / eID) et ouvre ta Proposition de déclaration simplifiée ou ta déclaration Tax-on-web.",
      "2. Clique sur « Modifier ma proposition » puis encode uniquement les codes marqués AJOUTER ou MODIFIER ci-dessus.",
      "3. Garde tes preuves bancaires et fiches 281 disponibles (ne pas joindre sauf demande du SPF Finances).",
      "4. Lance « Calculer mon impôt » (Tax-Calc) pour vérifier le nouveau montant, puis signe et envoie ta déclaration.",
    ];
    let sy = y - 31;
    for (const s of steps) {
      cmds.push(`BT /F1 7.8 Tf ${MARGIN_X + 12} ${sy} Td ${toWinAnsiPdfString(s)} Tj ET`);
      sy -= 13;
    }
  }

  // Pied de page
  cmds.push("0.85 0.88 0.92 RG 0.5 w");
  cmds.push(`${MARGIN_X} 38 m ${MARGIN_X + CONTENT_W} 38 l S`);
  cmds.push("0.45 0.5 0.57 rg");
  cmds.push(
    `BT /F1 8 Tf ${MARGIN_X} 24 Td ${toWinAnsiPdfString(
      "Ankora (ankora.be) — Audit personnel d'aide à la déclaration belge · Vérifie toujours le calcul final sur MyMinfin."
    )} Tj ET`
  );
  cmds.push(`BT /F2 8 Tf ${MARGIN_X + CONTENT_W - 44} 24 Td ${toWinAnsiPdfString("Page 1/1")} Tj ET`);

  const streamBody = cmds.join("\n") + "\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [5 0 R] /Count 1 >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>`,
    `<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream`,
  ];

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
