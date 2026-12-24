"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Scale,
  ShieldCheck,
  Sparkles,
  SlidersHorizontal,
  Plus,
  Pencil,
  Trash2,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { CategoryIcon } from "./CategoryIcon";
import { AppleSelect } from "./AppleSelect";
import { InfoTooltip } from "./InfoTooltip";
import {
  computeMonthlySummary,
  formatEur,
  getLocalYearMonth,
  round2,
} from "@/lib/budget";
import {
  computeBudgetShares,
  computeCashUse,
  computeEnvelopeSpending,
  computeFinancialHealth,
  listEnvelopeCategories,
} from "@/lib/financial-health";
import { dailySpendingAmount } from "@/lib/daily-spending";
import { computeLoanDebt } from "@/lib/loan-debt";
import { SMART_CATEGORIES, getCategoryMeta, resolveCategoryId } from "@/lib/smart-categories";
import type { BootstrapPayload, CategoryBudget } from "@/lib/types";

interface AnalyticsViewProps {
  data: BootstrapPayload;
  onSaveBudget?: (payload: {
    id?: string;
    category: string;
    monthly_limit: number;
    color: string;
  }) => Promise<void>;
  onDeleteBudget?: (id: string) => Promise<void>;
}

/** Génère un chemin SVG fluide (Catmull-Rom → cubic Bézier) pour un rendu moderne façon Apple Stocks/Health. */
function buildSmoothSplinePath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function AnalyticsView({ data, onSaveBudget, onDeleteBudget }: AnalyticsViewProps) {
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<CategoryBudget | null>(null);
  const [budgetCat, setBudgetCat] = useState("Courses");
  const [budgetLimitStr, setBudgetLimitStr] = useState("350");
  const [budgetColor, setBudgetColor] = useState("#5eead4");
  const [savingBudget, setSavingBudget] = useState(false);
  const [confirmDeleteBudgetId, setConfirmDeleteBudgetId] = useState<string | null>(null);

  const currentYm = useMemo(() => getLocalYearMonth(), []);

  // Dépenses réelles de vie courante du mois par catégorie (hors factures fixes & SPF)
  const monthlySpentByCategory = useMemo(
    () => computeEnvelopeSpending(data, currentYm),
    [data, currentYm]
  );

  const cashUse = useMemo(() => computeCashUse(data, currentYm), [data, currentYm]);

  const envelopeOptions = useMemo(() => {
    const names = listEnvelopeCategories(data);
    const saved = editingBudget && resolveCategoryId(editingBudget.category);
    return saved && !names.includes(saved) ? [...names, saved] : names;
  }, [data, editingBudget]);

  const findEnvelope = (category: string) =>
    data.categoryBudgets.find((b) => resolveCategoryId(b.category) === resolveCategoryId(category));

  // Une seule enveloppe par catégorie : prévenir avant d'en remplacer une
  const sameCategory = findEnvelope(budgetCat);
  const conflict = sameCategory && sameCategory.id !== editingBudget?.id ? sameCategory : null;

  const openNewBudget = () => {
    setEditingBudget(null);
    setBudgetCat(envelopeOptions.find((category) => !findEnvelope(category)) ?? "Courses");
    setBudgetLimitStr("250");
    setBudgetColor("#5eead4");
    setBudgetSheetOpen(true);
  };

  const openEditBudget = (b: CategoryBudget) => {
    setEditingBudget(b);
    setBudgetCat(resolveCategoryId(b.category));
    setBudgetLimitStr(String(b.monthly_limit));
    setBudgetColor(b.color || "#5eead4");
    setBudgetSheetOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Number(budgetLimitStr.replace(",", "."));
    if (editingBudget && conflict) return;
    if (!onSaveBudget || !budgetCat.trim() || !Number.isFinite(limit) || limit <= 0) return;
    setSavingBudget(true);
    try {
      await onSaveBudget({
        id: editingBudget?.id,
        // Remplacer vise l'enveloppe existante, même si elle porte un autre nom de la catégorie
        category: conflict?.category ?? budgetCat.trim(),
        monthly_limit: limit,
        color: budgetColor,
      });
      setBudgetSheetOpen(false);
    } finally {
      setSavingBudget(false);
    }
  };

  const summary = useMemo(
    () =>
      computeMonthlySummary(
        data.settings,
        data.accounts,
        data.recurringItems,
        data.commitments
      ),
    [data]
  );

  // Palette adaptée au thème : Dark Mode inchangé, Light Mode WCAG AA haute lisibilité
  const isLight = data.settings.theme === "light";
  const palette = isLight
    ? {
        sage: "#047857",       // Emerald 700 (5.48:1 sur blanc)
        teal: "#047857",       // Emerald 700
        slateBlue: "#1d4ed8",  // Blue 700 (6.7:1 sur blanc)
        warmSand: "#b45309",   // Amber 700 (5.02:1 sur blanc)
        softCoral: "#b91c1c",  // Red 700 (6.47:1 sur blanc)
        mutedSlate: "#475569", // Slate 600 (7.0:1 sur blanc)
      }
    : {
        sage: "#5eead4",       // vert d'eau doux
        teal: "#2dd4bf",       // sarcelle apaisée
        slateBlue: "#7aa2f7",  // bleu ardoise subtil
        warmSand: "#d4a853",   // or mat discret
        softCoral: "#e07a7a",  // corail feutré (jamais néon)
        mutedSlate: "#94a3b8", // gris bleuté
      };

  const adaptAccent = (hex: string | null | undefined, fallback: string) => {
    const raw = (hex || fallback).toLowerCase();
    if (!isLight) return raw;
    if (raw === "#5eead4" || raw === "#2dd4bf" || raw === "#30d158") return "#047857";
    if (raw === "#7aa2f7" || raw === "#0a84ff") return "#1d4ed8";
    if (raw === "#d4a853" || raw === "#ffd60a") return "#b45309";
    if (raw === "#e07a7a" || raw === "#ff453a") return "#b91c1c";
    if (raw === "#a78bfa") return "#6d28d9";
    return raw;
  };

  const dailyAccountName =
    data.accounts.find((a) => a.role === "daily")?.name ?? "Compte quotidien";

  const loans = useMemo(() => computeLoanDebt(data), [data]);

  // Calcul du Score de Santé Financière (0..100) + points forts / alertes
  const health = useMemo(() => {
    const result = computeFinancialHealth(summary, data.recurringItems, loans);
    const { score } = result;
    if (score === null) return { ...result, label: "Score à compléter", accent: palette.mutedSlate };
    return {
      ...result,
      label:
        score >= 80 ? "Excellente santé" : score >= 65 ? "Équilibre serein" : "Vigilance douce",
      accent: score >= 80 ? palette.sage : score >= 65 ? palette.slateBlue : palette.warmSand,
    };
  }, [
    summary,
    data.recurringItems,
    loans,
    palette.sage,
    palette.slateBlue,
    palette.warmSand,
    palette.mutedSlate,
  ]);

  // Courbe moderne de vélocité des dépenses du mois (courbe lissée + dégradé + point interactif)
  const velocity = useMemo(() => {
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const today = Math.min(daysInMonth, now.getDate());
    const currentYm = getLocalYearMonth(now);

    const monthExpenses = data.transactions
      .filter((t) => t.occurred_on.startsWith(currentYm))
      .map((t) => ({ occurred_on: t.occurred_on, amount: dailySpendingAmount(t, data) }));

    const budgetTarget = round2(summary.recommendedTransferToDaily);

    const chartLeft = 10;
    const chartRight = 350;
    const chartTop = 16;
    const chartBottom = 136;
    const chartWidth = chartRight - chartLeft;
    const chartHeight = chartBottom - chartTop;

    const dailyPoints: {
      day: number;
      daySpent: number;
      cumulative: number;
      expected: number;
    }[] = [];

    let running = 0;
    for (let d = 1; d <= today; d++) {
      const dayStr = `${currentYm}-${String(d).padStart(2, "0")}`;
      const daySum = round2(
        monthExpenses
          .filter((t) => t.occurred_on === dayStr)
          .reduce((s, t) => s + t.amount, 0)
      );
      running = round2(running + daySum);
      dailyPoints.push({
        day: d,
        daySpent: daySum,
        cumulative: running,
        expected: round2((budgetTarget / daysInMonth) * d),
      });
    }

    const expectedToday = round2((budgetTarget / daysInMonth) * today);
    const delta = round2(expectedToday - running);
    const maxY = Math.max(budgetTarget * 1.05, running * 1.12, 100);
    const projectedEndOfMonth = today > 0 ? round2((Math.max(0, running) / today) * daysInMonth) : 0;

    const toX = (day: number) =>
      daysInMonth <= 1 ? chartLeft : chartLeft + ((day - 1) / (daysInMonth - 1)) * chartWidth;
    const toY = (val: number) =>
      chartBottom - Math.min(1, Math.max(0, val / maxY)) * chartHeight;

    const svgPoints = dailyPoints.map((pt) => ({
      ...pt,
      x: toX(pt.day),
      y: toY(pt.cumulative),
      idealY: toY(pt.expected),
    }));

    // Ligne de courbe lissée (ajoute origine jour 1 si un seul jour)
    const curveCoords =
      svgPoints.length === 1
        ? [
            { x: chartLeft, y: chartBottom },
            { x: Math.max(chartLeft + 18, svgPoints[0].x), y: svgPoints[0].y },
          ]
        : svgPoints.map((p) => ({ x: p.x, y: p.y }));

    const linePath = buildSmoothSplinePath(curveCoords);
    const lastCoord = curveCoords[curveCoords.length - 1] ?? { x: chartLeft, y: chartBottom };
    const areaPath =
      curveCoords.length > 0
        ? `${linePath} L ${lastCoord.x.toFixed(1)} ${chartBottom} L ${curveCoords[0].x.toFixed(1)} ${chartBottom} Z`
        : "";

    const idealStart = { x: chartLeft, y: toY(0) };
    const idealEnd = { x: chartRight, y: toY(budgetTarget) };

    const gridLines = [0.25, 0.5, 0.75, 1].map((ratio) => ({
      y: chartBottom - ratio * chartHeight,
      label: formatEur(round2(maxY * ratio), true),
    }));

    return {
      today,
      daysInMonth,
      running,
      expectedToday,
      budgetTarget,
      projectedEndOfMonth,
      delta,
      svgPoints,
      linePath,
      areaPath,
      idealStart,
      idealEnd,
      gridLines,
      chartLeft,
      chartRight,
      chartBottom,
      lastCoord,
    };
  }, [data, summary]);

  const activePoint =
    selectedDayIndex !== null && velocity.svgPoints[selectedDayIndex]
      ? velocity.svgPoints[selectedDayIndex]
      : velocity.svgPoints[velocity.svgPoints.length - 1] ?? null;

  const activeDelta = activePoint
    ? round2(activePoint.expected - activePoint.cumulative)
    : velocity.delta;
  const velocityAccent = activeDelta >= 0 ? palette.teal : palette.softCoral;

  // Patrimoine Net
  const netWorthReal = round2(
    summary.totalNetWorth - summary.totalCommitmentsRemaining - loans.remaining
  );
  const liquidVsDebtMax = Math.max(
    1,
    summary.totalNetWorth,
    summary.totalCommitmentsRemaining,
    loans.remaining
  );

  // Règle 50 / 30 / 20, en parts des rentrées du mois
  const [needsPct, wantsPct, saveDebtPct] = useMemo(() => computeBudgetShares(summary), [summary]);

  return (
    <div className="space-y-4 pb-6">
      {/* 1. Score de Santé Financière — palette calme et structurée */}
      <section className="apple-hero p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
              <Activity className="h-3.5 w-3.5" style={{ color: health.accent }} />
              Diagnostic Ankora
            </div>
            <h2 className="mt-2.5 text-[23px] font-semibold tracking-tight">{health.label}</h2>
            <p className="mt-1 text-[13px] leading-snug text-[var(--text-secondary)]">
              Lecture synthétique de ton équilibre mensuel, tes provisions et ton épargne.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10.5px] tabular-nums">
              {health.breakdown.map((b) => (
                <span
                  key={b.label}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2 py-0.5 text-[var(--text-secondary)]"
                >
                  {b.label}{" "}
                  <strong className="text-[var(--text-primary)]">
                    {b.label === "Base" ? b.pts : b.pts > 0 ? `+${b.pts}` : b.pts}
                  </strong>
                </span>
              ))}
            </div>
          </div>

          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <defs>
                <linearGradient id="ankoraHealthRing" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={health.accent} stopOpacity="1" />
                  <stop offset="100%" stopColor={palette.slateBlue} stopOpacity="0.85" />
                </linearGradient>
              </defs>
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="rgba(148,163,184,0.14)"
                strokeWidth="7"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="url(#ankoraHealthRing)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${((health.score ?? 0) / 100) * (2 * Math.PI * 40)} ${2 * Math.PI * 40}`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="display-figure text-[24px] font-semibold">{health.score ?? "–"}</span>
              <span className="text-[10px] font-medium text-[var(--text-muted)]">sur 100</span>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3.5">
            <p
              className="flex items-center gap-1.5 text-[12px] font-semibold"
              style={{ color: palette.sage }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Points solides
            </p>
            <ul className="space-y-1.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
              {health.strengths.map((s, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: palette.sage }}
                  />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3.5">
            <p
              className="flex items-center gap-1.5 text-[12px] font-semibold"
              style={{ color: palette.warmSand }}
            >
              <AlertTriangle className="h-3.5 w-3.5" /> Points d&apos;attention
            </p>
            <ul className="space-y-1.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
              {health.warnings.map((w, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: palette.warmSand }}
                  />
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 2. Vélocité des dépenses — graphique moderne spline + dégradé doux + inspection par jour */}
      <section className="apple-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-control)]">
                <TrendingUp className="h-3.5 w-3.5" style={{ color: velocityAccent }} />
              </span>
              <div>
                <h3 className="flex items-center gap-1.5 text-[14px] font-semibold tracking-tight">
                  <span>Vélocité du mois</span>
                  <InfoTooltip
                    label="Vélocité du mois"
                    text="Compare ce que tu as déjà dépensé en vie courante (hors factures fixes, remboursements reçus déduits) au rythme idéal pour tenir tout le mois sans dépasser ton budget libre."
                  />
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Jour {activePoint?.day ?? velocity.today} sur {velocity.daysInMonth} · cumul vie courante face au rythme idéal
                </p>
              </div>
            </div>
          </div>

          <div className="text-right">
            <p className="display-figure text-[20px] font-semibold tabular-nums">
              {formatEur(activePoint?.cumulative ?? velocity.running)}
            </p>
            {velocity.budgetTarget > 0 && (
              <span
                className="mt-0.5 inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                style={{
                  backgroundColor:
                    activeDelta >= 0 ? "rgba(45, 212, 191, 0.12)" : "rgba(224, 122, 122, 0.14)",
                  color: velocityAccent,
                }}
              >
                {activeDelta >= 0
                  ? `${formatEur(activeDelta)} sous le rythme`
                  : `+${formatEur(Math.abs(activeDelta))} au-dessus du rythme`}
              </span>
            )}
          </div>
        </div>

        {/* Panneau graphique moderne */}
        <div className="mt-4 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/80 px-3 pb-3 pt-4">
          {activePoint && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
              <span className="font-medium text-[var(--text-primary)]">
                Jour {activePoint.day} · Cumul {formatEur(activePoint.cumulative)}
                {activePoint.daySpent > 0 ? ` (+${formatEur(activePoint.daySpent)} ce jour)` : ""}
              </span>
              <span className="text-[var(--text-muted)]">
                Repère jour {activePoint.day} : {formatEur(activePoint.expected)}
              </span>
            </div>
          )}

          <svg
            viewBox="0 0 360 150"
            className="h-40 w-full select-none overflow-visible"
            role="img"
            aria-label="Graphique de vélocité des dépenses mensuelles"
            onMouseLeave={() => setSelectedDayIndex(null)}
          >
            <defs>
              <linearGradient id="velocityAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={velocityAccent} stopOpacity="0.28" />
                <stop offset="85%" stopColor={velocityAccent} stopOpacity="0.03" />
                <stop offset="100%" stopColor={velocityAccent} stopOpacity="0" />
              </linearGradient>
              <filter id="velocityGlow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Lignes horizontales discrètes */}
            {velocity.gridLines.map((line, i) => (
              <g key={i}>
                <line
                  x1={velocity.chartLeft}
                  x2={velocity.chartRight}
                  y1={line.y}
                  y2={line.y}
                  stroke="rgba(148,163,184,0.12)"
                  strokeWidth="1"
                />
                <text
                  x={velocity.chartRight}
                  y={line.y - 4}
                  textAnchor="end"
                  fill="rgba(148,163,184,0.55)"
                  fontSize="9"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  {line.label}
                </text>
              </g>
            ))}

            {/* Base horizontale */}
            <line
              x1={velocity.chartLeft}
              x2={velocity.chartRight}
              y1={velocity.chartBottom}
              y2={velocity.chartBottom}
              stroke="rgba(148,163,184,0.18)"
              strokeWidth="1"
            />

            {/* Trajectoire idéale en pointillés fins */}
            <line
              x1={velocity.idealStart.x}
              y1={velocity.idealStart.y}
              x2={velocity.idealEnd.x}
              y2={velocity.idealEnd.y}
              stroke="rgba(148,163,184,0.42)"
              strokeWidth="1.5"
              strokeDasharray="4 5"
            />

            {/* Remplissage dégradé sous la courbe */}
            {velocity.areaPath && <path d={velocity.areaPath} fill="url(#velocityAreaGrad)" />}

            {/* Courbe lissée principale */}
            {velocity.linePath && (
              <path
                d={velocity.linePath}
                fill="none"
                stroke={velocityAccent}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Repère vertical discret sur le jour inspecté */}
            {activePoint && (
              <line
                x1={activePoint.x}
                x2={activePoint.x}
                y1={16}
                y2={velocity.chartBottom}
                stroke={isLight ? "rgba(15,23,42,0.22)" : "rgba(255,255,255,0.14)"}
                strokeWidth="1"
                strokeDasharray="2 3"
              />
            )}

            {/* Point lumineux du jour courant / sélectionné */}
            {activePoint && (
              <g filter="url(#velocityGlow)">
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="6.5"
                  fill={velocityAccent}
                  fillOpacity="0.22"
                />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="3.5"
                  fill={velocityAccent}
                  stroke={isLight ? "#ffffff" : "#0b0f17"}
                  strokeWidth="1.5"
                />
              </g>
            )}

            {/* Zones tactiles / survol interactives par jour */}
            {velocity.svgPoints.map((pt, idx) => (
              <rect
                key={pt.day}
                x={Math.max(velocity.chartLeft, pt.x - 8)}
                y={12}
                width={16}
                height={velocity.chartBottom - 12}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setSelectedDayIndex(idx)}
                onClick={() => setSelectedDayIndex(idx)}
              />
            ))}
          </svg>

          {/* Même largeur que la courbe : 160 px de haut pour un dessin de 360 × 150 */}
          <div className="mx-auto mt-1.5 grid max-w-[384px] grid-cols-[1fr_auto_1fr] px-2.5 text-[10.5px] text-[var(--text-muted)]">
            <span>1er</span>
            <span>Milieu du mois</span>
            <span className="text-right">Fin ({velocity.daysInMonth})</span>
          </div>
        </div>

        {/* 3 repères synthétiques sous le graphique */}
        <div className="mt-3 grid grid-cols-3 gap-2 text-[11.5px] tabular-nums">
          <div className="rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/60 px-2.5 py-2">
            <p className="text-[10.5px] text-[var(--text-muted)]">Budget libre / mois</p>
            <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
              {formatEur(velocity.budgetTarget)}
            </p>
            <p className="mt-0.5 text-[9.5px] leading-tight text-[var(--text-muted)]">
              Plafond vie courante
            </p>
          </div>
          <div className="rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/60 px-2.5 py-2">
            <p className="text-[10.5px] text-[var(--text-muted)]">Repère au jour {velocity.today}</p>
            <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
              {formatEur(velocity.expectedToday)}
            </p>
            <p className="mt-0.5 text-[9.5px] leading-tight text-[var(--text-muted)]">
              Rythme idéal à date
            </p>
          </div>
          <div className="rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/60 px-2.5 py-2">
            <p className="text-[10.5px] text-[var(--text-muted)]">Tendance fin mois</p>
            <p className="mt-0.5 font-semibold" style={{ color: velocity.delta >= 0 ? palette.teal : palette.softCoral }}>
              {formatEur(velocity.projectedEndOfMonth)}
            </p>
            <p className="mt-0.5 text-[9.5px] leading-tight text-[var(--text-muted)]">
              Si même rythme au {velocity.daysInMonth}
            </p>
          </div>
        </div>

        <p className="mt-2.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/45 px-3 py-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
          {velocity.budgetTarget <= 0 ? (
            <>
              <strong className="text-[var(--text-primary)]">Pas de budget libre calculé :</strong>{" "}
              {summary.monthlyIncome > 0
                ? "tes charges du mois prennent toutes tes rentrées."
                : "ajoute tes rentrées dans Factures pour le connaître."}
            </>
          ) : velocity.delta >= 0 ? (
            <>
              <strong className="text-[var(--text-primary)]">Rythme maîtrisé :</strong> tu dépenses{" "}
              <strong className="tabular-nums text-[var(--text-primary)]">
                {formatEur(velocity.delta)}
              </strong>{" "}
              de moins que la courbe idéale (ligne pointillée). Tu es bien parti pour finir le mois sous ton budget libre.
            </>
          ) : (
            <>
              <strong className="text-[var(--text-primary)]">Rythme plus rapide que prévu :</strong> tu as déjà dépensé{" "}
              <strong className="tabular-nums text-[var(--text-primary)]">
                {formatEur(Math.abs(velocity.delta))}
              </strong>{" "}
              de plus que le repère du jour {velocity.today} ({formatEur(velocity.expectedToday)}). En gardant ce rythme, tu finirais autour de{" "}
              <strong className="tabular-nums text-[var(--text-primary)]">
                {formatEur(velocity.projectedEndOfMonth)}
              </strong>{" "}
              au lieu de {formatEur(velocity.budgetTarget)}.
            </>
          )}
        </p>

        {cashUse.withdrawn > 0 && (
          <p className="mt-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/45 px-3 py-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">Espèces :</strong>{" "}
            {formatEur(cashUse.withdrawn)} retirés ce mois, {formatEur(cashUse.noted)} d&apos;achats
            notés.{" "}
            {cashUse.toNote > 0 ? (
              <>
                <strong className="tabular-nums text-[var(--text-primary)]">
                  {formatEur(cashUse.toNote)}
                </strong>{" "}
                restent à noter et ne sont pas dans tes dépenses.
              </>
            ) : (
              "Tout est noté."
            )}
          </p>
        )}
      </section>

      {/* 3. Enveloppes mensuelles par catégorie variable */}
      <section className="apple-card p-5">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)]" />
            <div>
              <h3 className="text-[14.5px] font-semibold">Enveloppes mensuelles variables</h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Suivi de tes dépenses du mois face à tes repères
              </p>
            </div>
          </div>
          {onSaveBudget && (
            <button
              type="button"
              onClick={openNewBudget}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-95"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--brand-strong)]" /> Enveloppe
            </button>
          )}
        </div>

        {(data.categoryBudgets ?? []).length === 0 ? (
          <p className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/50 px-4 py-5 text-center text-[12.5px] text-[var(--text-muted)]">
            Aucune enveloppe configurée. Ajoute un repère mensuel (Courses, Loisirs, Carburant…).
          </p>
        ) : (
          <div className="space-y-3">
            {(data.categoryBudgets ?? []).map((b) => {
              const spent = monthlySpentByCategory.get(resolveCategoryId(b.category)) ?? 0;
              const pct = b.monthly_limit > 0 ? Math.round((spent / b.monthly_limit) * 100) : 0;
              const remaining = round2(b.monthly_limit - spent);
              const meta = getCategoryMeta(b.category);
              const barColor =
                pct > 100
                  ? palette.softCoral
                  : pct >= 85
                    ? palette.warmSand
                    : adaptAccent(b.color, palette.sage);

              return (
                <div
                  key={b.id}
                  className="rounded-[15px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/55 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]"
                        style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
                      >
                        <CategoryIcon category={b.category} className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                          {b.category}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {remaining >= 0
                            ? `Il reste ${formatEur(remaining)} ce mois`
                            : `Dépassé de ${formatEur(Math.abs(remaining))}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-[12.5px] font-semibold tabular-nums">
                        <span style={{ color: barColor }}>{formatEur(spent)}</span>
                        <span className="text-[var(--text-muted)]"> / {formatEur(b.monthly_limit)}</span>
                      </span>
                      {onSaveBudget && (
                        <button
                          type="button"
                          onClick={() => openEditBudget(b)}
                          aria-label={`Modifier l'enveloppe ${b.category}`}
                          className="rounded-full p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {onDeleteBudget &&
                        (confirmDeleteBudgetId === b.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteBudget(b.id);
                              setConfirmDeleteBudgetId(null);
                            }}
                            className="rounded-full bg-[var(--red)] px-2 py-0.5 text-[10px] font-bold text-white"
                          >
                            Confirmer ?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteBudgetId(b.id);
                              setTimeout(() => setConfirmDeleteBudgetId(null), 4000);
                            }}
                            aria-label={`Supprimer l'enveloppe ${b.category}`}
                            className="rounded-full p-1 text-[var(--text-muted)] transition hover:text-[var(--red)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>

                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control-strong)]">
                    <div
                      style={{
                        width: `${Math.max(0, Math.min(100, pct))}%`,
                        backgroundColor: barColor,
                        opacity: 0.85,
                      }}
                      className="h-full rounded-full transition-all duration-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Répartition 50 / 30 / 20 — barres sobres et harmonisées */}
      <section className="apple-card p-5">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[var(--text-secondary)]" />
            <h3 className="text-[14.5px] font-semibold">Équilibre 50 / 30 / 20</h3>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Sparkles className="h-3 w-3" /> Repère indicatif
          </span>
        </div>

        <div className="space-y-3.5">
          {[
            {
              label: "Charges essentielles & lissage",
              actual: needsPct,
              target: 50,
              color: needsPct <= 50 ? palette.teal : palette.warmSand,
              amount: summary.monthlyFixedBills + summary.monthlySmoothedProvisions,
            },
            {
              label: `Vie courante (${dailyAccountName})`,
              actual: wantsPct,
              target: 30,
              color: palette.slateBlue,
              amount: summary.recommendedTransferToDaily,
            },
            {
              label: "Épargne libre & remboursements",
              actual: saveDebtPct,
              target: 20,
              color: palette.sage,
              amount: summary.recommendedFreeSavings + summary.monthlyCommitments,
            },
          ].map((row) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="font-medium text-[var(--text-primary)]">{row.label}</span>
                <span className="tabular-nums">
                  <strong style={{ color: row.color }}>{row.actual} %</strong>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {" "}
                    · cible {row.target} % · {formatEur(row.amount)}
                  </span>
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control-strong)]">
                <div
                  style={{
                    width: `${Math.min(100, row.actual)}%`,
                    backgroundColor: row.color,
                    opacity: 0.9,
                  }}
                  className="h-full rounded-full transition-all duration-500"
                />
                <span
                  style={{ left: `${row.target}%` }}
                  className="absolute inset-y-0 w-[1.5px] bg-[var(--text-muted)]/60"
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Patrimoine Net Réel — sobriété Apple Card */}
      <section className="apple-card p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" style={{ color: palette.sage }} />
            <h3 className="flex items-center gap-1.5 text-[14.5px] font-semibold">
              <span>Patrimoine net réel</span>
              <InfoTooltip
                label="Patrimoine net réel"
                text="Total de tes liquidités disponibles sur tous tes comptes, moins tes engagements et ce qu'il reste à payer sur tes crédits, intérêts compris."
              />
            </h3>
          </div>
          <span
            className="display-figure text-[20px] font-semibold tabular-nums"
            style={{ color: netWorthReal >= 0 ? palette.sage : palette.warmSand }}
          >
            {formatEur(netWorthReal)}
          </span>
        </div>

        <div className="mt-4 space-y-3 text-[12.5px]">
          <div className="space-y-1.5">
            <div className="flex justify-between tabular-nums">
              <span className="text-[var(--text-secondary)]">Liquidités cumulées</span>
              <strong style={{ color: palette.sage }}>{formatEur(summary.totalNetWorth)}</strong>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control-strong)]">
              <div
                style={{
                  width: `${Math.max(0, Math.min(100, Math.round((summary.totalNetWorth / liquidVsDebtMax) * 100)))}%`,
                  backgroundColor: palette.sage,
                  opacity: 0.85,
                }}
                className="h-full rounded-full"
              />
            </div>
          </div>

          {[
            { label: "Engagements restants (SPF)", amount: summary.totalCommitmentsRemaining },
            ...(loans.remaining > 0
              ? [{ label: "Crédits restants (factures)", amount: loans.remaining }]
              : []),
          ].map((debt) => (
            <div key={debt.label} className="space-y-1.5">
              <div className="flex justify-between tabular-nums">
                <span className="text-[var(--text-secondary)]">{debt.label}</span>
                <strong style={{ color: palette.warmSand }}>−{formatEur(debt.amount)}</strong>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control-strong)]">
                <div
                  style={{
                    width: `${Math.max(0, Math.min(100, Math.round((debt.amount / liquidVsDebtMax) * 100)))}%`,
                    backgroundColor: palette.warmSand,
                    opacity: 0.8,
                  }}
                  className="h-full rounded-full"
                />
              </div>
            </div>
          ))}

          {loans.undated && (
            <p className="text-[11.5px] leading-relaxed text-[var(--text-muted)]">
              Un crédit de tes factures n&apos;est pas encore compté ici : ouvre-le dans Factures et
              choisis sa dernière mensualité.
            </p>
          )}
        </div>
      </section>

      {/* BottomSheet Ajout / Édition d'une enveloppe variable */}
      <BottomSheet
        open={budgetSheetOpen}
        onClose={() => setBudgetSheetOpen(false)}
        title={editingBudget ? "Modifier l'enveloppe" : "Nouvelle enveloppe mensuelle"}
        subtitle="Fixez un repère mensuel pour maîtriser une catégorie variable"
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
              Catégorie suivie
            </label>
            <AppleSelect
              value={budgetCat}
              onChange={setBudgetCat}
              options={envelopeOptions.map((category) => ({
                value: category,
                label: category,
                hint: SMART_CATEGORIES.some((c) => c.id === category)
                  ? undefined
                  : "Ta catégorie",
              }))}
            />
            {conflict && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-[12px] border border-[var(--gold)]/35 bg-[var(--gold-soft)] px-3 py-2 text-[12px] leading-relaxed text-[var(--text-primary)]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
                <span>
                  Tu as déjà une enveloppe {conflict.category} à {formatEur(conflict.monthly_limit)}.{" "}
                  {editingBudget
                    ? "Choisis une autre catégorie."
                    : "Si tu continues, ce nouveau plafond la remplacera."}
                </span>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
              Plafond mensuel conseillé (€)
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              value={budgetLimitStr}
              onChange={(e) => setBudgetLimitStr(e.target.value)}
              placeholder="Ex. 350"
              className="apple-input w-full px-3.5 py-2.5 text-[16px] font-bold tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
              Teinte sobre
            </label>
            <div className="flex gap-2">
              {["#5eead4", "#7aa2f7", "#d4a853", "#a78bfa", "#e07a7a"].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setBudgetColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-8 w-8 rounded-full border-2 transition ${
                    budgetColor === hex ? "scale-110 border-white" : "border-transparent opacity-70"
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingBudget || Boolean(editingBudget && conflict)}
            className="apple-btn-primary w-full rounded-[15px] py-3 text-[14px] font-semibold"
          >
            {savingBudget
              ? "Enregistrement..."
              : conflict && !editingBudget
                ? "Remplacer l'enveloppe"
                : "Enregistrer l'enveloppe"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
