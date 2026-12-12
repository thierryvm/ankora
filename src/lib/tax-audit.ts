import {
  estimateTaxCategoryBenefit,
  formatEur,
  round2,
  TAX_CATEGORIES,
  type TaxCategoryMeta,
} from "./budget";

export interface ExtractedTaxCode {
  rawCode: string; // ex. "1390"
  categoryCode: string | null; // ex. "pension_alimentaire"
  label: string;
  amount: number;
  snippet: string;
}

export interface MyMinfinParseResult {
  detectedIncomeYear: number | null;
  detectedTaxAssessmentYear: number | null;
  salaryDetected: number | null;
  extractedCodes: ExtractedTaxCode[];
  byCategory: Record<string, number>;
  pageCount: number;
  rawCharCount: number;
}

export type AuditRowStatus =
  | "missing_on_myminfin"
  | "mismatch"
  | "match"
  | "only_on_myminfin"
  | "empty";

export interface TaxAuditRow {
  meta: TaxCategoryMeta;
  declaredAmount: number;
  ankoraAmount: number;
  correctedAmount: number;
  status: AuditRowStatus;
  diagnosis: string;
  warning: string | null;
  actionLabel: "AJOUTER" | "MODIFIER" | "CONFORME" | "AUCUNE";
}

// Mapping officiel des codes belges Tax-on-web (Déclarant 1 & 2) vers nos rubriques Ankora
const CODE_TO_CATEGORY: Record<string, { category: string; label: string }> = {
  "1390": { category: "pension_alimentaire", label: "Pension / Rente alimentaire" },
  "2390": { category: "pension_alimentaire", label: "Pension / Rente alimentaire (conj.)" },
  "1361": { category: "epargne_pension", label: "Épargne-pension" },
  "2361": { category: "epargne_pension", label: "Épargne-pension (conj.)" },
  "1353": { category: "epargne_long_terme", label: "Assurance-vie / Épargne long terme" },
  "2353": { category: "epargne_long_terme", label: "Assurance-vie / Épargne long terme (conj.)" },
  "1437": { category: "dividendes_exoneres", label: "Précompte mobilier dividendes" },
  "2437": { category: "dividendes_exoneres", label: "Précompte mobilier dividendes (conj.)" },
  "1384": { category: "garde_enfants", label: "Frais de garde d'enfants" },
  "2384": { category: "garde_enfants", label: "Frais de garde d'enfants (conj.)" },
  "1394": { category: "dons", label: "Dons à des institutions agréées" },
  "2394": { category: "dons", label: "Dons à des institutions agréées (conj.)" },
  "3366": { category: "titres_services", label: "Titres-services (Wallonie/Bruxelles)" },
  "4366": { category: "titres_services", label: "Titres-services (conj.)" },
  "3364": { category: "titres_services", label: "Chèques ALE / Titres-services" },
  "4364": { category: "titres_services", label: "Chèques ALE / Titres-services (conj.)" },
  "1258": { category: "frais_pro", label: "Frais professionnels réels" },
  "2258": { category: "frais_pro", label: "Frais professionnels réels (conj.)" },
  "3370": { category: "hypotheque", label: "Crédit hypothécaire / Habitation" },
  "4370": { category: "hypotheque", label: "Crédit hypothécaire / Habitation (conj.)" },
  "3372": { category: "hypotheque", label: "Crédit hypothécaire / Chèque Habitat" },
  "4372": { category: "hypotheque", label: "Crédit hypothécaire / Chèque Habitat (conj.)" },
  "3360": { category: "hypotheque", label: "Emprunt hypothécaire" },
  "4360": { category: "hypotheque", label: "Emprunt hypothécaire (conj.)" },
  "1370": { category: "hypotheque", label: "Emprunt hypothécaire (fédéral)" },
  "2370": { category: "hypotheque", label: "Emprunt hypothécaire (fédéral conj.)" },
};

const KNOWN_CODES = Object.keys(CODE_TO_CATEGORY);

/**
 * Parse un nombre formaté à la belge / européenne ("1.440,00", "1 440,00", "1440.50", "850")
 */
export function parseBelgianAmount(raw: string): number | null {
  const cleaned = raw.replace(/[\u00a0\u202f\s€]/g, "").trim();
  if (!cleaned) return null;

  // Format belge standard avec virgule décimale : 1.440,00 ou 1440,50
  if (/^\d{1,3}(?:\.\d{3})*,\d{1,2}$/.test(cleaned) || /^\d+,\d{1,2}$/.test(cleaned)) {
    const val = Number(cleaned.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(val) ? round2(val) : null;
  }

  // Format point décimal simple : 1440.50
  if (/^\d+\.\d{1,2}$/.test(cleaned)) {
    const val = Number(cleaned);
    return Number.isFinite(val) ? round2(val) : null;
  }

  // Format entier avec séparateur de milliers par point : 1.440
  if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
    const val = Number(cleaned.replace(/\./g, ""));
    return Number.isFinite(val) ? round2(val) : null;
  }

  // Entier simple : 1440
  if (/^\d{1,7}$/.test(cleaned)) {
    const val = Number(cleaned);
    return Number.isFinite(val) ? round2(val) : null;
  }

  return null;
}

/**
 * Extrait les codes Tax-on-web et leurs montants depuis le texte d'une Proposition de
 * déclaration simplifiée (PDS) ou déclaration PDF MyMinfin.
 */
export function parseMyMinfinText(rawText: string, pageCount = 1): MyMinfinParseResult {
  const normalized = rawText.replace(/\r/g, "\n").replace(/\u00a0/g, " ");

  // 1. Détection de l'année de revenus / exercice d'imposition belge
  let detectedIncomeYear: number | null = null;
  let detectedTaxAssessmentYear: number | null = null;

  const revMatch = normalized.match(/revenus?\s*(?:de\s*l['’]ann[eé]e\s*)?(202\d)/i);
  if (revMatch) {
    detectedIncomeYear = Number(revMatch[1]);
    detectedTaxAssessmentYear = detectedIncomeYear + 1;
  }
  const exMatch = normalized.match(/exercice\s*d['’]imposition\s*(202\d)/i);
  if (exMatch) {
    detectedTaxAssessmentYear = Number(exMatch[1]);
    if (!detectedIncomeYear) {
      detectedIncomeYear = detectedTaxAssessmentYear - 1;
    }
  }

  // 2. Détection éventuelle des rémunérations (code 1250 / 2250) à titre informatif
  let salaryDetected: number | null = null;
  const salaryRegex =
    /(?:^|[^\d])(1250|2250)(?:-\d{2})?(?:[^\d\n]{0,45}?)(\d{1,3}(?:[.\s]\d{3})+,\d{2}|\d+,\d{2}|\d{4,6}(?:\.\d{2})?)/;
  const salMatch = normalized.match(salaryRegex);
  if (salMatch) {
    const parsedSal = parseBelgianAmount(salMatch[2]);
    if (parsedSal !== null && parsedSal > 500) {
      salaryDetected = parsedSal;
    }
  }

  // 3. Extraction de chaque code Tax-on-web connu (ligne par ligne + fenêtre locale)
  // Supporte les formats MyMinfin officiels : "1390-60   1.440,00", "Code 1361 / 2361   1 050,00 €", "1394 120"
  const extractedCodes: ExtractedTaxCode[] = [];
  const seenKeys = new Set<string>();
  const byCategory: Record<string, number> = {};
  const knownCodeSet = new Set(KNOWN_CODES);

  const codeFindRegex = new RegExp(`(?:^|[^\\d])(${KNOWN_CODES.join("|")})(?:-\\d{2})?(?!\\d)`, "g");
  const decimalAmountRegex = /(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+\.\d{2})/g;
  const fallbackIntRegex = /(?:^|[^\d/-])(\d{2,6})(?:\s*€|\b)/g;

  const lines = normalized.split("\n");
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    codeFindRegex.lastIndex = 0;
    const lineMatches = Array.from(line.matchAll(codeFindRegex));
    if (lineMatches.length === 0) continue;

    for (let i = 0; i < lineMatches.length; i++) {
      const m = lineMatches[i];
      const rawCode = m[1];
      const matchStart = (m.index ?? 0) + m[0].length;
      const nextMatchStart =
        i + 1 < lineMatches.length ? (lineMatches[i + 1].index ?? line.length) : line.length;

      // Si on a "1361 / 2361", ignorer le second code collé par "/" pour ne pas dupliquer
      const afterCodeFull = line.slice(matchStart);
      const isPartnerPair = /^\s*\/\s*\d{4}/.test(afterCodeFull);
      const searchWindow = isPartnerPair
        ? afterCodeFull.replace(/^\s*\/\s*\d{4}(?:-\d{2})?/, "").slice(0, 90)
        : line.slice(matchStart, Math.min(nextMatchStart, matchStart + 90));

      // 1) Priorité absolue aux montants belges décimaux (ex. 1.440,00 ou 1 050,00)
      decimalAmountRegex.lastIndex = 0;
      let chosenRaw: string | null = null;
      const decMatches = Array.from(searchWindow.matchAll(decimalAmountRegex));
      if (decMatches.length > 0) {
        // Sur un tableau avec une colonne "Pièces" puis "Total", le montant final est le premier décimal
        chosenRaw = decMatches[0][1];
      } else {
        // 2) Fallback entier explicite (en excluant les années 202x et les codes 4 chiffres connus)
        fallbackIntRegex.lastIndex = 0;
        for (const im of searchWindow.matchAll(fallbackIntRegex)) {
          const candidate = im[1];
          if (/^202\d$/.test(candidate) || knownCodeSet.has(candidate)) continue;
          chosenRaw = candidate;
          break;
        }
      }

      if (!chosenRaw) continue;
      const amount = parseBelgianAmount(chosenRaw);
      if (amount === null || amount < 0 || amount > 500000) continue;

      const info = CODE_TO_CATEGORY[rawCode];
      const dedupKey = `${info?.category ?? rawCode}-${amount.toFixed(2)}`;
      if (seenKeys.has(dedupKey)) {
        if (isPartnerPair) i++; // saute le code conjoint de la paire "1361 / 2361"
        continue;
      }
      seenKeys.add(dedupKey);

      extractedCodes.push({
        rawCode,
        categoryCode: info?.category ?? null,
        label: info?.label ?? `Code ${rawCode}`,
        amount,
        snippet: line.slice(0, 76),
      });

      if (info?.category) {
        byCategory[info.category] = round2((byCategory[info.category] ?? 0) + amount);
      }

      if (isPartnerPair) i++;
    }
  }

  return {
    detectedIncomeYear,
    detectedTaxAssessmentYear,
    salaryDetected,
    extractedCodes,
    byCategory,
    pageCount,
    rawCharCount: normalized.length,
  };
}

/**
 * Croise les montants lus sur la déclaration MyMinfin avec les montants prouvés dans Ankora.
 */
export function buildTaxAuditRows(
  parsed: MyMinfinParseResult,
  ankoraTotalsByCategory: Record<string, number>,
  year: number
): TaxAuditRow[] {
  return TAX_CATEGORIES.filter((cat) => cat.code !== "impots_versements").map((meta) => {
    const declaredAmount = round2(parsed.byCategory[meta.code] ?? 0);
    const ankoraAmount = round2(ankoraTotalsByCategory[meta.code] ?? 0);
    const diff = round2(ankoraAmount - declaredAmount);

    let status: AuditRowStatus = "empty";
    let correctedAmount = declaredAmount;
    let diagnosis = "Aucun montant détecté sur MyMinfin ni dans Ankora pour cette rubrique.";
    let actionLabel: TaxAuditRow["actionLabel"] = "AUCUNE";

    if (declaredAmount === 0 && ankoraAmount > 0) {
      status = "missing_on_myminfin";
      correctedAmount = ankoraAmount;
      actionLabel = "AJOUTER";
      diagnosis = `Oubli détecté sur MyMinfin : ${formatEur(ankoraAmount)} sont prouvés dans Ankora mais absents du code ${meta.copyCode}.`;
    } else if (declaredAmount > 0 && ankoraAmount === 0) {
      status = "only_on_myminfin";
      correctedAmount = declaredAmount;
      actionLabel = "CONFORME";
      diagnosis = `Pré-rempli sur MyMinfin (${formatEur(declaredAmount)}) via fiche officielle (${meta.ficheRef}). Vérifiez le montant avec votre attestation.`;
    } else if (declaredAmount > 0 && ankoraAmount > 0) {
      if (Math.abs(diff) <= 1) {
        status = "match";
        correctedAmount = declaredAmount;
        actionLabel = "CONFORME";
        diagnosis = `Parfaitement aligné entre MyMinfin et vos pièces Ankora (${formatEur(declaredAmount)}).`;
      } else {
        status = "mismatch";
        correctedAmount = Math.max(declaredAmount, ankoraAmount);
        actionLabel = "MODIFIER";
        diagnosis =
          ankoraAmount > declaredAmount
            ? `Écart de +${formatEur(diff)} en votre faveur : Ankora recense ${formatEur(ankoraAmount)} contre ${formatEur(declaredAmount)} sur MyMinfin.`
            : `MyMinfin indique ${formatEur(declaredAmount)} (vs ${formatEur(ankoraAmount)} encodés dans Ankora). Vérifiez la fiche ${meta.ficheRef}.`;
      }
    }

    const benefit = estimateTaxCategoryBenefit(meta.code, correctedAmount, year);

    return {
      meta,
      declaredAmount,
      ankoraAmount,
      correctedAmount,
      status,
      diagnosis,
      warning: benefit.warning,
      actionLabel,
    };
  });
}

export interface RegularizationSummary {
  declaredBenefit: number;
  correctedBenefit: number;
  netDelta: number; // > 0 : en votre faveur (remboursement/réduction) ; < 0 : en votre défaveur
  direction: "favorable" | "unfavorable" | "neutral";
  headline: string;
  detail: string;
}

export interface BelgianRectificationStatus {
  incomeYear: number;
  assessmentYear: number;
  level: "direct" | "reclamation_1y" | "degrevement_5y" | "expired";
  badge: string;
  explanation: string;
}

export interface MultiYearDocument {
  id: string;
  fileName: string;
  incomeYear: number;
  parsed: MyMinfinParseResult;
}

export interface MultiYearAnomaly {
  categoryCode: string;
  label: string;
  copyCode: string;
  previousYear: number;
  previousAmount: number;
  targetYear: number;
  targetAmount: number;
  severity: "missing" | "drop";
  message: string;
  rectification: BelgianRectificationStatus;
}

/**
 * Estime la régularisation fiscale potentielle (dans un sens ou dans l'autre)
 * entre les montants lus sur MyMinfin et les montants corrigés.
 */
export function computeRegularizationSummary(
  rows: TaxAuditRow[],
  year: number
): RegularizationSummary {
  let declaredBenefit = 0;
  let correctedBenefit = 0;
  let alimonyDeltaBase = 0;

  for (const row of rows) {
    const before = estimateTaxCategoryBenefit(row.meta.code, row.declaredAmount, year);
    const after = estimateTaxCategoryBenefit(row.meta.code, row.correctedAmount, year);
    declaredBenefit = round2(declaredBenefit + before.estimatedSaving);
    correctedBenefit = round2(correctedBenefit + after.estimatedSaving);

    if (row.meta.code === "pension_alimentaire") {
      // Estimation prudente au taux marginal médian belge (40 %) sur la quotité déductible
      const rate = year <= 2024 ? 0.8 : year === 2025 ? 0.7 : year === 2026 ? 0.6 : 0.5;
      alimonyDeltaBase = round2(
        alimonyDeltaBase + (row.correctedAmount - row.declaredAmount) * rate * 0.4
      );
    }
  }

  const netDelta = round2(correctedBenefit - declaredBenefit + alimonyDeltaBase);
  if (netDelta > 1) {
    return {
      declaredBenefit,
      correctedBenefit,
      netDelta,
      direction: "favorable",
      headline: `Régularisation estimée en votre faveur : +${formatEur(netDelta)}`,
      detail:
        "Économie d'impôt ou remboursement supplémentaire estimé (hors additionnels communaux et hors plafonds spécifiques de votre situation). Vérifiez toujours le calcul exact dans Tax-Calc sur MyMinfin.",
    };
  }
  if (netDelta < -1) {
    return {
      declaredBenefit,
      correctedBenefit,
      netDelta,
      direction: "unfavorable",
      headline: `Attention : impact estimé en votre défaveur (${formatEur(netDelta)})`,
      detail:
        "La baisse d'une rubrique déjà pré-remplie réduirait votre avantage fiscal. Vérifiez vos fiches 281 et attestations officielles avant de diminuer un montant sur MyMinfin.",
    };
  }
  return {
    declaredBenefit,
    correctedBenefit,
    netDelta: 0,
    direction: "neutral",
    headline: "Régularisation neutre (aucun écart chiffré estimé)",
    detail:
      "Les réductions directes estimées sont identiques avant et après audit. Contrôlez tout de même vos justificatifs (fiches 281) et les rubriques non chiffrées automatiquement.",
  };
}

/**
 * Évalue la recevabilité indicative d'une rectification ou réclamation selon le droit fiscal belge (CIR 92).
 */
export function getBelgianRectificationWindow(
  incomeYear: number,
  currentCalendarYear = new Date().getFullYear()
): BelgianRectificationStatus {
  const assessmentYear = incomeYear + 1;
  const ageYears = currentCalendarYear - assessmentYear;

  if (ageYears <= 0) {
    return {
      incomeYear,
      assessmentYear,
      level: "direct",
      badge: "Modifiable sur Tax-on-web",
      explanation: `Revenus ${incomeYear} (ex. ${assessmentYear}) : modification directe possible sur MyMinfin avant la date limite légale (1 seule modification en ligne via Tax-on-web).`,
    };
  }
  if (ageYears === 1) {
    return {
      incomeYear,
      assessmentYear,
      level: "reclamation_1y",
      badge: "Réclamation 1 an (art. 371)",
      explanation: `Revenus ${incomeYear} (ex. ${assessmentYear}) : si votre Avertissement-Extrait de Rôle (AER) date de moins d'un an (+ 3 jours ouvrables), une réclamation officielle via MyMinfin est généralement encore recevable.`,
    };
  }
  if (ageYears <= 5) {
    return {
      incomeYear,
      assessmentYear,
      level: "degrevement_5y",
      badge: "Dégrèvement d'office (≤ 5 ans)",
      explanation: `Revenus ${incomeYear} (ex. ${assessmentYear}) : délai de réclamation ordinaire probablement dépassé, mais un dégrèvement d'office (art. 376 CIR 92, jusqu'à 5 ans) peut parfois s'appliquer en cas d'erreur matérielle, double emploi ou fait nouveau probant — à vérifier avec un comptable ou le SPF.`,
    };
  }
  return {
    incomeYear,
    assessmentYear,
    level: "expired",
    badge: "Délai ordinaire prescrit",
    explanation: `Revenus ${incomeYear} (ex. ${assessmentYear}) : au-delà de 5 ans, la rectification ordinaire est en principe prescrite.`,
  };
}

/**
 * Compare 2 ou 3 déclarations PDF MyMinfin entre années consécutives pour repérer
 * une déduction oubliée d'une année sur l'autre et indiquer la recevabilité légale.
 */
export function buildMultiYearComparison(docs: MultiYearDocument[]): MultiYearAnomaly[] {
  if (docs.length < 2) return [];
  const sorted = [...docs].sort((a, b) => a.incomeYear - b.incomeYear);
  const anomalies: MultiYearAnomaly[] = [];
  const metaByCode = new Map(TAX_CATEGORIES.map((c) => [c.code, c]));

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const rectStatus = getBelgianRectificationWindow(curr.incomeYear);

    for (const [catCode, prevAmt] of Object.entries(prev.parsed.byCategory)) {
      if (prevAmt <= 0 || catCode === "impots_versements") continue;
      const currAmt = round2(curr.parsed.byCategory[catCode] ?? 0);
      const meta = metaByCode.get(catCode);
      if (!meta) continue;

      if (currAmt === 0) {
        anomalies.push({
          categoryCode: catCode,
          label: meta.label,
          copyCode: meta.copyCode,
          previousYear: prev.incomeYear,
          previousAmount: prevAmt,
          targetYear: curr.incomeYear,
          targetAmount: 0,
          severity: "missing",
          message: `Présent en ${prev.incomeYear} (${formatEur(prevAmt)}), totalement absent en ${curr.incomeYear} (code ${meta.copyCode}). Oubli probable ?`,
          rectification: rectStatus,
        });
      } else if (currAmt < prevAmt * 0.65 && prevAmt - currAmt >= 100) {
        anomalies.push({
          categoryCode: catCode,
          label: meta.label,
          copyCode: meta.copyCode,
          previousYear: prev.incomeYear,
          previousAmount: prevAmt,
          targetYear: curr.incomeYear,
          targetAmount: currAmt,
          severity: "drop",
          message: `Forte baisse entre ${prev.incomeYear} (${formatEur(prevAmt)}) et ${curr.incomeYear} (${formatEur(currAmt)}) sur le code ${meta.copyCode}. Vérifiez qu'aucune pièce ne manque.`,
          rectification: rectStatus,
        });
      }
    }
  }

  return anomalies;
}

export const SAMPLE_PDS_TEXT = `SPF FINANCES — Proposition de déclaration simplifiée (PDS)
Exercice d'imposition 2027 — Revenus de l'année 2026
Cadre IV — Traitements et salaires
1250-06   36.420,00
Cadre X — Dépenses donnant droit à des réductions d'impôt
1361-89   1.050,00
1394-56   120,00
3366-24   810,00
(Note : Cadre VIII Rentes alimentaires 1390-60 non pré-rempli par l'administration)`;
