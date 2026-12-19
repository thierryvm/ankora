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
  documentKind: "aer" | "pds" | "declaration" | "unknown";
  salaryDetected: number | null;
  replacementIncomeDetected: number | null;
  unemploymentDetected: number | null;
  totalGrossIncome: number | null;
  withholdingTaxDetected: number | null;
  municipalRatePct: number | null;
  municipalTaxAmount: number | null;
  csssAmount: number | null;
  finalBalanceAmount: number | null;
  finalBalanceDirection: "to_pay" | "refund" | "neutral" | null;
  extractedCodes: ExtractedTaxCode[];
  byCategory: Record<string, number>;
  pageCount: number;
  rawCharCount: number;
}

export interface AccountantCheckItem {
  label: string;
  status: "ok" | "warning" | "info";
  detail: string;
}

export interface AccountantDiagnostic {
  totalGrossIncome: number;
  withholdingTax: number;
  withholdingRatePct: number | null;
  estimatedIppTotal: number | null;
  estimatedBalanceDelta: number | null;
  checks: AccountantCheckItem[];
  whyReasons: string[];
  actionTips: string[];
}

export interface MultiYearEvolutionRow {
  incomeYear: number;
  assessmentYear: number;
  fileName: string;
  totalGrossIncome: number | null;
  replacementIncome: number | null;
  withholdingTax: number | null;
  withholdingRatePct: number | null;
  totalDeductions: number;
  municipalRatePct: number | null;
  finalBalanceAmount: number | null;
  finalBalanceDirection: "to_pay" | "refund" | "neutral" | null;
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

  // 1b. Détection du type de document (AER, PDS ou déclaration)
  const lowerNorm = normalized.toLowerCase();
  const documentKind: MyMinfinParseResult["documentKind"] =
    lowerNorm.includes("avertissement-extrait") || lowerNorm.includes("avertissement extrait")
      ? "aer"
      : lowerNorm.includes("proposition de déclaration simplifiée") ||
          lowerNorm.includes("proposition de declaration simplifiee")
        ? "pds"
        : lowerNorm.includes("tax-on-web") || lowerNorm.includes("déclaration") || lowerNorm.includes("declaration")
          ? "declaration"
          : "unknown";

  // Helper d'extraction d'une somme de codes officiels belges (ex. 1250/2250, 1266/1269/1271, 1286/1287/1288)
  const extractSumForCodes = (codes: string[]): number | null => {
    const rx = new RegExp(
      `(?:^|[^\\d])(${codes.join("|")})(?:-\\d{2})?(?!\\d)(?:[^\\d\\n]{0,55}?)(\\d{1,3}(?:[.\\s]\\d{3})+,\\d{2}|\\d+,\\d{2})`,
      "g"
    );
    let total = 0;
    let found = false;
    const seen = new Set<string>();
    for (const m of normalized.matchAll(rx)) {
      const code = m[1];
      const val = parseBelgianAmount(m[2]);
      if (val === null || val <= 0 || val > 1_000_000) continue;
      const k = `${code}-${val.toFixed(2)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      total = round2(total + val);
      found = true;
    }
    return found ? total : null;
  };

  // 2. Détection des revenus (salaires, indemnités mutuelle/maladie/invalidité, chômage) & précompte retenu
  const salaryDetected = extractSumForCodes(["1250", "2250"]);
  const replacementIncomeDetected = extractSumForCodes([
    "1266",
    "2266",
    "1269",
    "2269",
    "1271",
    "2271",
    "1268",
    "2268",
  ]);
  const unemploymentDetected = extractSumForCodes(["1260", "2260"]);
  const grossSum = round2(
    (salaryDetected ?? 0) + (replacementIncomeDetected ?? 0) + (unemploymentDetected ?? 0)
  );
  const totalGrossIncome = grossSum > 0 ? grossSum : null;
  const withholdingTaxDetected = extractSumForCodes([
    "1286",
    "2286",
    "1287",
    "2287",
    "1288",
    "2288",
    "1225",
    "2225",
  ]);

  // 2b. Taxe communale (% et montant), Cotisation spéciale sécurité sociale (CSSS) & solde final AER
  let municipalRatePct: number | null = null;
  let municipalTaxAmount: number | null = null;
  const muniRateMatch = normalized.match(
    /(?:taxe\s+communale|additionnels?\s+communaux|imp[oô]t\s+communal)[^\n]{0,60}?(\d{1,2}(?:[,.]\d{1,2})?)\s*%/i
  );
  if (muniRateMatch) {
    const r = Number(muniRateMatch[1].replace(",", "."));
    if (Number.isFinite(r) && r > 0 && r <= 15) municipalRatePct = round2(r);
  }
  const muniAmtMatch = normalized.match(
    /(?:taxe\s+communale|additionnels?\s+communaux|imp[oô]t\s+communal)[^\n]{0,90}?(\d{1,3}(?:[.\s]\d{3})*,\d{2})/i
  );
  if (muniAmtMatch) {
    const v = parseBelgianAmount(muniAmtMatch[1]);
    if (v !== null && v > 0 && v < 50_000) municipalTaxAmount = v;
  }

  let csssAmount: number | null = null;
  const csssMatch = normalized.match(
    /cotisation\s+sp[eé]ciale\s+(?:pour\s+la\s+)?s[eé]curit[eé]\s+sociale[^\n]{0,90}?(\d{1,3}(?:[.\s]\d{3})*,\d{2})/i
  );
  if (csssMatch) {
    const v = parseBelgianAmount(csssMatch[1]);
    if (v !== null && v >= 0 && v < 10_000) csssAmount = v;
  }

  let finalBalanceAmount: number | null = null;
  let finalBalanceDirection: MyMinfinParseResult["finalBalanceDirection"] = null;
  const payMatch = normalized.match(
    /(?:montant\s+[àa]\s+payer|solde\s+[àa]\s+payer|imp[oô]t\s+[àa]\s+payer|[àa]\s+payer\s+par\s+vous)[^\d\n]{0,60}?(\d{1,3}(?:[.\s]\d{3})*,\d{2})/i
  );
  const refundMatch = normalized.match(
    /(?:montant\s+[àa]\s+(?:vous\s+)?rembourser|solde\s+[àa]\s+rembourser|[àa]\s+vous\s+rembourser)[^\d\n]{0,60}?(\d{1,3}(?:[.\s]\d{3})*,\d{2})/i
  );
  if (payMatch) {
    const v = parseBelgianAmount(payMatch[1]);
    if (v !== null && v > 0) {
      finalBalanceAmount = v;
      finalBalanceDirection = "to_pay";
    }
  } else if (refundMatch) {
    const v = parseBelgianAmount(refundMatch[1]);
    if (v !== null && v > 0) {
      finalBalanceAmount = v;
      finalBalanceDirection = "refund";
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
    documentKind,
    salaryDetected,
    replacementIncomeDetected,
    unemploymentDetected,
    totalGrossIncome,
    withholdingTaxDetected,
    municipalRatePct,
    municipalTaxAmount,
    csssAmount,
    finalBalanceAmount,
    finalBalanceDirection,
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
      diagnosis = `Pré-rempli sur MyMinfin (${formatEur(declaredAmount)}) via fiche officielle (${meta.ficheRef}). Vérifie le montant avec ton attestation.`;
    } else if (declaredAmount > 0 && ankoraAmount > 0) {
      if (Math.abs(diff) <= 1) {
        status = "match";
        correctedAmount = declaredAmount;
        actionLabel = "CONFORME";
        diagnosis = `Parfaitement aligné entre MyMinfin et tes pièces Ankora (${formatEur(declaredAmount)}).`;
      } else {
        status = "mismatch";
        correctedAmount = Math.max(declaredAmount, ankoraAmount);
        actionLabel = "MODIFIER";
        diagnosis =
          ankoraAmount > declaredAmount
            ? `Écart de +${formatEur(diff)} en ta faveur : Ankora recense ${formatEur(ankoraAmount)} contre ${formatEur(declaredAmount)} sur MyMinfin.`
            : `MyMinfin indique ${formatEur(declaredAmount)} (vs ${formatEur(ankoraAmount)} encodés dans Ankora). Vérifie la fiche ${meta.ficheRef}.`;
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
      headline: `Régularisation estimée en ta faveur : +${formatEur(netDelta)}`,
      detail:
        "Économie d'impôt ou remboursement supplémentaire estimé (hors additionnels communaux et hors plafonds spécifiques de ta situation). Vérifie toujours le calcul exact dans Tax-Calc sur MyMinfin.",
    };
  }
  if (netDelta < -1) {
    return {
      declaredBenefit,
      correctedBenefit,
      netDelta,
      direction: "unfavorable",
      headline: `Attention : impact estimé en ta défaveur (${formatEur(netDelta)})`,
      detail:
        "La baisse d'une rubrique déjà pré-remplie réduirait ton avantage fiscal. Vérifie tes fiches 281 et attestations officielles avant de diminuer un montant sur MyMinfin.",
    };
  }
  return {
    declaredBenefit,
    correctedBenefit,
    netDelta: 0,
    direction: "neutral",
    headline: "Régularisation neutre (aucun écart chiffré sur les déductions)",
    detail:
      "Les réductions directes estimées sont identiques avant et après audit. Consulte le diagnostic façon comptable ci-dessous pour comprendre le calcul global de ton impôt.",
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

/**
 * Estime de façon indicative l'impôt IPP belge (barème progressif officiel 2024-2026,
 * isolé sans personne à charge) pour contrôler l'ordre de grandeur d'un AER et expliquer
 * concrètement pourquoi l'utilisateur paie un supplément ou reçoit un remboursement.
 */
export function buildAccountantDiagnostic(
  parsed: MyMinfinParseResult,
  rows: TaxAuditRow[],
  incomeYear: number
): AccountantDiagnostic {
  const totalGrossIncome = parsed.totalGrossIncome ?? 0;
  const withholdingTax = parsed.withholdingTaxDetected ?? 0;
  const withholdingRatePct =
    totalGrossIncome > 0 && parsed.withholdingTaxDetected !== null
      ? round2((withholdingTax / totalGrossIncome) * 100)
      : null;

  const checks: AccountantCheckItem[] = [];
  const whyReasons: string[] = [];
  const actionTips: string[] = [];

  // 1. Type de document et année
  const docLabel =
    parsed.documentKind === "aer"
      ? "Avertissement-Extrait de Rôle (AER)"
      : parsed.documentKind === "pds"
        ? "Proposition de déclaration simplifiée (PDS)"
        : "Déclaration fiscale MyMinfin";
  checks.push({
    label: "Document & exercice lus",
    status: "ok",
    detail: `${docLabel} · Revenus ${incomeYear} (exercice ${incomeYear + 1}) · ${parsed.pageCount} page(s), ${parsed.extractedCodes.length} code(s) de déduction repéré(s).`,
  });

  // 2. Revenus détectés
  if (totalGrossIncome > 0) {
    const parts: string[] = [];
    if (parsed.salaryDetected) parts.push(`Salaires (1250) : ${formatEur(parsed.salaryDetected)}`);
    if (parsed.replacementIncomeDetected) {
      parts.push(`Indemnités mutuelle/remplacement (1266/1271) : ${formatEur(parsed.replacementIncomeDetected)}`);
    }
    if (parsed.unemploymentDetected) {
      parts.push(`Chômage (1260) : ${formatEur(parsed.unemploymentDetected)}`);
    }
    checks.push({
      label: "Revenus imposables détectés",
      status:
        parsed.salaryDetected && parsed.replacementIncomeDetected ? "warning" : "ok",
      detail: `Total ${formatEur(totalGrossIncome)} (${parts.join(" · ")}). Vérifie la concordance avec tes fiches 281.10 / 281.12.`,
    });
  } else {
    checks.push({
      label: "Revenus bruts (1250 / 1266)",
      status: "info",
      detail:
        "Codes revenus non trouvés dans cet extrait. Importe l'AER complet (toutes les pages) pour activer le contrôle complet du barème IPP.",
    });
  }

  // 3. Précompte professionnel retenu à la source
  if (parsed.withholdingTaxDetected !== null && totalGrossIncome > 0) {
    const isLowWithholding = totalGrossIncome > 20_000 && (withholdingRatePct ?? 0) < 17;
    checks.push({
      label: "Précompte professionnel retenu (1286/1287)",
      status: isLowWithholding ? "warning" : "ok",
      detail: `${formatEur(withholdingTax)} déjà payés à la source, soit ${withholdingRatePct} % de tes revenus bruts.${
        isLowWithholding ? " Taux de retenue faible par rapport aux tranches IPP belges." : ""
      }`,
    });
  } else {
    checks.push({
      label: "Précompte professionnel (1286/1287)",
      status: "info",
      detail:
        "Montant du précompte retenu non détecté automatiquement sur ce PDF (vérifie le code 1286/1287 sur ton AER).",
    });
  }

  // 4. Contrôle du barème IPP belge officiel (estimation indicative isolé sans personne à charge)
  let estimatedIppTotal: number | null = null;
  let estimatedBalanceDelta: number | null = null;
  if (totalGrossIncome > 0) {
    // Frais pro forfaitaires (salaires uniquement — les indemnités de remplacement n'ouvrent pas droit au forfait frais pro)
    const salaryBase = parsed.salaryDetected ?? 0;
    const flatCap = incomeYear <= 2024 ? 5750 : incomeYear === 2025 ? 5930 : 6070;
    const flatExpenses = round2(Math.min(flatCap, salaryBase * 0.3));
    const alimonyDeclared = parsed.byCategory["pension_alimentaire"] ?? 0;
    const alimonyRate = incomeYear <= 2024 ? 0.8 : incomeYear === 2025 ? 0.7 : 0.6;
    const alimonyDeduction = round2(alimonyDeclared * alimonyRate);
    const netTaxable = Math.max(0, round2(totalGrossIncome - flatExpenses - alimonyDeduction));

    // Barème progressif IPP belge indicatif (revenus 2024-2026)
    const b1 = incomeYear <= 2024 ? 15820 : 16320;
    const b2 = incomeYear <= 2024 ? 27920 : 28800;
    const b3 = incomeYear <= 2024 ? 48320 : 49840;
    const exemptQuota = incomeYear <= 2024 ? 10570 : 10910;

    let baseTax = 0;
    if (netTaxable > 0) baseTax += Math.min(netTaxable, b1) * 0.25;
    if (netTaxable > b1) baseTax += Math.min(netTaxable - b1, b2 - b1) * 0.4;
    if (netTaxable > b2) baseTax += Math.min(netTaxable - b2, b3 - b2) * 0.45;
    if (netTaxable > b3) baseTax += (netTaxable - b3) * 0.5;
    const stateTaxBeforeCredits = Math.max(0, round2(baseTax - exemptQuota * 0.25));

    // Réductions directes déclarées (épargne-pension, titres-services, dons…)
    let directCredits = 0;
    for (const r of rows) {
      if (r.declaredAmount > 0 && r.meta.code !== "pension_alimentaire") {
        directCredits = round2(
          directCredits + estimateTaxCategoryBenefit(r.meta.code, r.declaredAmount, incomeYear).estimatedSaving
        );
      }
    }
    const stateTaxNet = Math.max(0, round2(stateTaxBeforeCredits - directCredits));
    const muniRate = parsed.municipalRatePct ?? 7.5;
    const muniTax = parsed.municipalTaxAmount ?? round2(stateTaxNet * (muniRate / 100));
    const csssEst = parsed.csssAmount ?? (netTaxable > 19500 ? 250 : 0);
    estimatedIppTotal = round2(stateTaxNet + muniTax + csssEst);

    if (parsed.withholdingTaxDetected !== null) {
      estimatedBalanceDelta = round2(estimatedIppTotal - withholdingTax);
    }

    checks.push({
      label: "Contrôle barème IPP belge (ordre de grandeur)",
      status:
        parsed.finalBalanceDirection === "to_pay" &&
        parsed.finalBalanceAmount !== null &&
        estimatedBalanceDelta !== null &&
        Math.abs(parsed.finalBalanceAmount - estimatedBalanceDelta) > 1200
          ? "warning"
          : "ok",
      detail: `Impôt total estimé (État + ~${muniRate} % commune${
        csssEst > 0 ? " + CSSS" : ""
      }) : ~${formatEur(estimatedIppTotal)}${
        estimatedBalanceDelta !== null
          ? ` → écart estimé face au précompte : ${
              estimatedBalanceDelta >= 0
                ? `${formatEur(estimatedBalanceDelta)} à payer`
                : `${formatEur(Math.abs(estimatedBalanceDelta))} à récupérer`
            }.`
          : "."
      }`,
    });
  }

  // 5. Taxe communale & CSSS
  if (parsed.municipalRatePct || parsed.municipalTaxAmount || parsed.csssAmount) {
    const bits: string[] = [];
    if (parsed.municipalRatePct) bits.push(`Taxe communale : ${parsed.municipalRatePct} %`);
    if (parsed.municipalTaxAmount) bits.push(`Montant communal : ${formatEur(parsed.municipalTaxAmount)}`);
    if (parsed.csssAmount) bits.push(`CSSS : ${formatEur(parsed.csssAmount)}`);
    checks.push({
      label: "Additionnels communaux & CSSS",
      status: "info",
      detail: bits.join(" · "),
    });
  }

  // 6. Déductions & réductions d'impôt vérifiées
  const activeDeductions = rows.filter((r) => r.declaredAmount > 0);
  checks.push({
    label: "Déductions & réductions d'impôt contrôlées",
    status: activeDeductions.length > 0 ? "ok" : "warning",
    detail:
      activeDeductions.length > 0
        ? `${activeDeductions.length} rubrique(s) active(s) (${activeDeductions
            .map((r) => `${r.meta.copyCode} : ${formatEur(r.declaredAmount)}`)
            .join(", ")}).`
        : "Aucune réduction d'impôt détectée (épargne-pension, titres-services, dons, pension alimentaire…).",
  });

  // --- POURQUOI TU PAIES AUTANT (ou récupères) ---
  if (parsed.replacementIncomeDetected && parsed.replacementIncomeDetected > 0) {
    whyReasons.push(
      `Indemnités mutuelle / remplacement (${formatEur(parsed.replacementIncomeDetected)}) : en Belgique, le précompte légal retenu sur ces indemnités est souvent réduit (11,11 %, voire 0 % sur certains compléments d'assurance) et elles n'ouvrent pas droit au forfait de frais professionnels, alors qu'elles sont taxées au barème progressif (jusqu'à 40–45 % + commune).`
    );
  }
  if (parsed.salaryDetected && parsed.replacementIncomeDetected) {
    whyReasons.push(
      "Cumul salaire + indemnités sur la même année : chaque organisme calcule la retenue comme s'il était ton seul revenu (double bénéfice des tranches basses pendant l'année), puis le SPF additionne l'ensemble à la fin et réclame la différence."
    );
  }
  if (withholdingRatePct !== null && totalGrossIncome > 20_000 && withholdingRatePct < 17) {
    whyReasons.push(
      `Sous-précompte à la source (${withholdingRatePct} % retenus sur ${formatEur(totalGrossIncome)}) : ce taux est inférieur au taux moyen réel d'imposition en Belgique — le supplément final reflète surtout de l'impôt non retenu chaque mois, pas forcément une erreur du SPF.`
    );
  }
  if (parsed.municipalTaxAmount && parsed.municipalTaxAmount >= 250) {
    whyReasons.push(
      `Additionnels communaux (${parsed.municipalRatePct ? `${parsed.municipalRatePct} % · ` : ""}${formatEur(parsed.municipalTaxAmount)}) : cette taxe locale s'ajoute entièrement à l'impôt fédéral.`
    );
  }
  if (parsed.finalBalanceDirection === "to_pay" && parsed.finalBalanceAmount !== null) {
    if (
      estimatedBalanceDelta !== null &&
      Math.abs(parsed.finalBalanceAmount - estimatedBalanceDelta) > 1200
    ) {
      whyReasons.push(
        `Écart notable entre le solde AER (${formatEur(parsed.finalBalanceAmount)}) et l'estimation barème standard (${formatEur(estimatedBalanceDelta)}) : vérifie ta situation familiale (enfant à charge vs pension alimentaire), un éventuel revenu non repris ici (revenu cadastral, assurance-groupe) ou fais contrôler ton AER par un comptable.`
      );
    }
  }
  if (whyReasons.length === 0) {
    whyReasons.push(
      "Pour expliquer précisément un supplément ou un remboursement, importe ton Avertissement-Extrait de Rôle complet (avec les pages de calcul contenant les codes 1250, 1266 et 1286)."
    );
  }

  // --- PISTES CONCRÈTES POUR L'AN PROCHAIN ---
  if (!parsed.byCategory["epargne_pension"]) {
    actionTips.push(
      "Épargne-pension (code 1361) : verser jusqu'à 1 050 €/an donne 30 % de réduction directe, soit jusqu'à −315 € d'impôt fédéral (et ~−340 € avec la commune)."
    );
  }
  if (parsed.replacementIncomeDetected || (withholdingRatePct !== null && withholdingRatePct < 17)) {
    actionTips.push(
      "Anticiper le sous-précompte : crée une provision lissée « Impôt SPF » dans Ankora (ou demande une retenue volontaire / versements anticipés) pour étaler la charge mois par mois."
    );
  }
  if (parsed.byCategory["pension_alimentaire"]) {
    actionTips.push(
      "Pension alimentaire (code 1390) : rappelle-toi que la quotité déductible passe de 80 % (2024) à 70 % (2025), 60 % (2026) puis 50 % (2027), et qu'elle n'est jamais cumulable avec le même enfant à charge."
    );
  }
  actionTips.push(
    "Contrôle tes fiches 281.10 / 281.12 sur MyMinfin → Mes documents pour confirmer qu'aucun montant brut n'a été compté deux fois."
  );

  return {
    totalGrossIncome,
    withholdingTax,
    withholdingRatePct,
    estimatedIppTotal,
    estimatedBalanceDelta,
    checks,
    whyReasons,
    actionTips,
  };
}

/**
 * Synthèse tabulaire multi-années (2, 3, 4+ années) pour comparer l'évolution des revenus,
 * du précompte retenu, des déductions et du solde final d'une année sur l'autre.
 */
export function buildMultiYearEvolution(docs: MultiYearDocument[]): MultiYearEvolutionRow[] {
  return [...docs]
    .sort((a, b) => a.incomeYear - b.incomeYear)
    .map((d) => {
      const gross = d.parsed.totalGrossIncome;
      const wh = d.parsed.withholdingTaxDetected;
      const totalDeductions = round2(
        Object.entries(d.parsed.byCategory)
          .filter(([k]) => k !== "impots_versements")
          .reduce((s, [, v]) => s + v, 0)
      );
      return {
        incomeYear: d.incomeYear,
        assessmentYear: d.incomeYear + 1,
        fileName: d.fileName,
        totalGrossIncome: gross,
        replacementIncome: d.parsed.replacementIncomeDetected,
        withholdingTax: wh,
        withholdingRatePct:
          gross && gross > 0 && wh !== null ? round2((wh / gross) * 100) : null,
        totalDeductions,
        municipalRatePct: d.parsed.municipalRatePct,
        finalBalanceAmount: d.parsed.finalBalanceAmount,
        finalBalanceDirection: d.parsed.finalBalanceDirection,
      };
    });
}

export const SAMPLE_PDS_TEXT = `SPF FINANCES — Proposition de déclaration simplifiée (PDS)
Exercice d'imposition 2027 — Revenus de l'année 2026
Cadre IV — Traitements, salaires et indemnités
1250-06   21.420,00
1266-87   11.840,00
1286-67   4.120,00
Cadre X — Dépenses donnant droit à des réductions d'impôt
1361-89   1.050,00
1394-56   120,00
3366-24   810,00
Taxe communale 7,5 % : 398,00
Cotisation spéciale pour la sécurité sociale : 245,00
Montant à payer : 1.840,00
(Note : Cadre VIII Rentes alimentaires 1390-60 non pré-rempli par l'administration)`;
