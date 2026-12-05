"use client";

import { useMemo } from "react";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { computeMonthlySummary, formatEur, round2 } from "@/lib/budget";
import type { BootstrapPayload } from "@/lib/types";

interface AnalyticsViewProps {
  data: BootstrapPayload;
}

export function AnalyticsView({ data }: AnalyticsViewProps) {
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

  // Calcul du Score de Santé Financière (0..100) + points forts / alertes
  const health = useMemo(() => {
    const income = Math.max(1, summary.monthlyIncome);
    const fixedRatio = (summary.monthlyFixedBills + summary.monthlySmoothedProvisions) / income;
    const commitRatio = summary.monthlyCommitments / income;
    const savingsRatio = summary.recommendedFreeSavings / income;

    const smoothedItems = data.recurringItems.filter(
      (i) => i.kind === "smoothed_provision" && i.active
    );
    const totalAnnualSmoothTarget = smoothedItems.reduce((s, i) => s + i.amount, 0);
    const provisionCoverage =
      totalAnnualSmoothTarget > 0
        ? Math.min(1, summary.totalProvisionedReserve / totalAnnualSmoothTarget)
        : 1;

    let score = 50;
    if (fixedRatio <= 0.5) score += 18;
    else if (fixedRatio <= 0.6) score += 10;
    else score -= 8;

    if (savingsRatio >= 0.1) score += 15;
    else if (savingsRatio >= 0.05) score += 8;

    if (provisionCoverage >= 0.5) score += 10;
    else score += 4;

    if (summary.savingsFreePocket >= summary.monthlyFixedBills) score += 10;
    else if (summary.savingsFreePocket > 0) score += 5;
    else score -= 12;

    if (commitRatio > 0.15) score -= 8;

    score = Math.max(15, Math.min(98, Math.round(score)));

    const strengths: string[] = [];
    const warnings: string[] = [];

    if (savingsRatio >= 0.08) {
      strengths.push(
        `Épargne libre solide : ${Math.round(savingsRatio * 100)} % de vos rentrées (${formatEur(summary.recommendedFreeSavings)}/mois).`
      );
    } else {
      warnings.push(
        `Épargne libre basse (${Math.round(savingsRatio * 100)} %). L'idéal recommandé est d'atteindre 10 à 15 %.`
      );
    }

    if (summary.savingsFreePocket > 0) {
      strengths.push(
        `Votre épargne libre (${formatEur(summary.savingsFreePocket)}) est bien protégée au-delà de vos provisions (${formatEur(summary.totalProvisionedReserve)}).`
      );
    } else {
      warnings.push(
        `Votre compte épargne ne couvre pas encore l'ensemble des provisions déjà cumulées.`
      );
    }

    if (fixedRatio > 0.55) {
      warnings.push(
        `Charges fixes & lissage élevés : ${Math.round(fixedRatio * 100)} % de vos rentrées (repère idéal : ≤ 50 %).`
      );
    } else {
      strengths.push(
        `Poids maîtrisé des charges fixes (${Math.round(fixedRatio * 100)} % de vos rentrées).`
      );
    }

    if (summary.totalCommitmentsRemaining > 0) {
      warnings.push(
        `Engagements en cours (SPF / crédits) : ${formatEur(summary.totalCommitmentsRemaining)} restants à solder ou renégocier.`
      );
    } else {
      strengths.push("Aucun solde d'engagement ou de crédit restant.");
    }

    const label =
      score >= 80 ? "Excellente santé" : score >= 65 ? "Équilibre sain" : "Vigilance conseillée";
    const color = score >= 80 ? "#30d158" : score >= 65 ? "#2dd4bf" : "#ffd60a";

    return { score, label, color, strengths, warnings, fixedRatio, commitRatio, savingsRatio };
  }, [summary, data.recurringItems]);

  // Courbe de vélocité des dépenses du mois en cours (à la Copilot Money)
  const velocity = useMemo(() => {
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const today = Math.min(daysInMonth, now.getDate());
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    const monthExpenses = data.transactions.filter(
      (t) => t.kind === "expense" && t.occurred_on.startsWith(currentYm)
    );

    const budgetTarget = Math.max(100, summary.recommendedTransferToDaily + summary.monthlyFixedBills);
    const dailyCumulative: number[] = [];
    let running = 0;
    for (let d = 1; d <= today; d++) {
      const dayStr = `${currentYm}-${String(d).padStart(2, "0")}`;
      const daySum = monthExpenses
        .filter((t) => t.occurred_on === dayStr)
        .reduce((s, t) => s + t.amount, 0);
      running = round2(running + daySum);
      dailyCumulative.push(running);
    }

    const expectedToday = round2((budgetTarget / daysInMonth) * today);
    const delta = round2(expectedToday - running);
    const maxY = Math.max(budgetTarget, running, 100);

    // Points SVG (viewBox 320 x 120)
    const idealLine = `0,110 320,${Math.round(110 - (budgetTarget / maxY) * 95)}`;
    const actualPoints = dailyCumulative
      .map((val, idx) => {
        const x = Math.round(((idx + 1) / daysInMonth) * 320);
        const y = Math.round(110 - (val / maxY) * 95);
        return `${x},${y}`;
      })
      .join(" ");

    return {
      today,
      daysInMonth,
      running,
      expectedToday,
      budgetTarget,
      delta,
      idealLine,
      actualPoints: actualPoints || "0,110",
    };
  }, [data.transactions, summary]);

  // Patrimoine Net (à la Finary)
  const netWorthReal = round2(summary.totalNetWorth - summary.totalCommitmentsRemaining);
  const liquidVsDebtMax = Math.max(1, summary.totalNetWorth, summary.totalCommitmentsRemaining);

  // Règle 50 / 30 / 20
  const income = Math.max(1, summary.monthlyIncome);
  const needsPct = Math.round(
    ((summary.monthlyFixedBills + summary.monthlySmoothedProvisions) / income) * 100
  );
  const wantsPct = Math.round((summary.recommendedTransferToDaily / income) * 100);
  const saveDebtPct = Math.max(
    0,
    Math.round(((summary.recommendedFreeSavings + summary.monthlyCommitments) / income) * 100)
  );

  return (
    <div className="space-y-4 pb-6">
      {/* 1. Score de Santé Financière + Diagnostic Ce qui va / À surveiller */}
      <section className="apple-hero p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-strong)]">
              <Activity className="h-3.5 w-3.5" /> Diagnostic Ankora
            </div>
            <h2 className="mt-2 text-[24px] font-bold tracking-tight">{health.label}</h2>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              Synthèse automatique de votre équilibre budgétaire, provisions et épargne.
            </p>
          </div>

          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="9"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={health.color}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${(health.score / 100) * (2 * Math.PI * 40)} ${2 * Math.PI * 40}`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="display-figure text-[24px] font-bold">{health.score}</span>
              <span className="text-[10px] font-semibold text-[var(--text-muted)]">/ 100</span>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-[16px] bg-[var(--green-soft)] p-3.5">
            <p className="flex items-center gap-1.5 text-[12px] font-bold text-[var(--green)]">
              <CheckCircle2 className="h-4 w-4" /> Ce qui va bien
            </p>
            <ul className="space-y-1.5 text-[12px] text-[var(--text-primary)]">
              {health.strengths.map((s, idx) => (
                <li key={idx}>• {s}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-2 rounded-[16px] bg-[var(--gold-soft)] p-3.5">
            <p className="flex items-center gap-1.5 text-[12px] font-bold text-[var(--gold)]">
              <AlertTriangle className="h-4 w-4" /> Points à surveiller
            </p>
            <ul className="space-y-1.5 text-[12px] text-[var(--text-primary)]">
              {health.warnings.map((w, idx) => (
                <li key={idx}>• {w}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 2. Vélocité des dépenses du mois (style Copilot Money) */}
      <section className="apple-card p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
              <TrendingUp className="h-3.5 w-3.5" /> Vélocité du mois (Jour {velocity.today}/{velocity.daysInMonth})
            </p>
            <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
              {velocity.delta >= 0
                ? `Rythme maîtrisé : ${formatEur(velocity.delta)} sous la trajectoire théorique.`
                : `Rythme accéléré : ${formatEur(Math.abs(velocity.delta))} au-dessus de la trajectoire.`}
            </p>
          </div>
          <span className="display-figure text-[18px] font-bold">
            {formatEur(velocity.running)}
          </span>
        </div>

        <div className="mt-4 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3">
          <svg viewBox="0 0 320 120" className="h-32 w-full overflow-visible">
            {/* Ligne idéale pointillée */}
            <polyline
              fill="none"
              stroke="rgba(148,163,184,0.45)"
              strokeWidth="2"
              strokeDasharray="5 5"
              points={velocity.idealLine}
            />
            {/* Courbe réelle cumulée */}
            <polyline
              fill="none"
              stroke={velocity.delta >= 0 ? "#2dd4bf" : "#ff453a"}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={velocity.actualPoints}
            />
          </svg>
          <div className="mt-1 flex justify-between text-[11px] text-[var(--text-muted)]">
            <span>1er du mois</span>
            <span>Pointillé = rythme idéal · Plein = dépenses réelles</span>
            <span>Fin de mois</span>
          </div>
        </div>
      </section>

      {/* 3. Répartition comparée à la règle 50 / 30 / 20 (style Monarch) */}
      <section className="apple-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Scale className="h-4 w-4 text-[var(--brand-strong)]" />
          <h3 className="text-[15px] font-semibold">Votre répartition face à la règle 50 / 30 / 20</h3>
        </div>

        <div className="space-y-3">
          {[
            {
              label: "Charges essentielles & lissage",
              actual: needsPct,
              target: 50,
              color: needsPct <= 55 ? "#14b8a6" : "#ffd60a",
              amount: summary.monthlyFixedBills + summary.monthlySmoothedProvisions,
            },
            {
              label: "Vie courante & plaisirs (Revolut)",
              actual: wantsPct,
              target: 30,
              color: "#0a84ff",
              amount: summary.recommendedTransferToDaily,
            },
            {
              label: "Épargne libre & remboursement SPF",
              actual: saveDebtPct,
              target: 20,
              color: "#30d158",
              amount: summary.recommendedFreeSavings + summary.monthlyCommitments,
            },
          ].map((row) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium">{row.label}</span>
                <span className="tabular-nums">
                  <strong style={{ color: row.color }}>{row.actual} %</strong>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {" "}
                    (cible {row.target} % · {formatEur(row.amount)})
                  </span>
                </span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
                <div
                  style={{ width: `${Math.min(100, row.actual)}%`, backgroundColor: row.color }}
                  className="h-full rounded-full transition-all duration-500"
                />
                <span
                  style={{ left: `${row.target}%` }}
                  className="absolute inset-y-0 w-0.5 bg-white/50"
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Bilan Patrimoine Net (style Finary) */}
      <section className="apple-card p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--green)]" />
            <h3 className="text-[15px] font-semibold">Patrimoine net réel</h3>
          </div>
          <span
            className={`display-figure text-[20px] font-bold ${
              netWorthReal >= 0 ? "text-[var(--green)]" : "text-[var(--gold)]"
            }`}
          >
            {formatEur(netWorthReal)}
          </span>
        </div>

        <div className="mt-4 space-y-3 text-[13px]">
          <div className="space-y-1">
            <div className="flex justify-between tabular-nums">
              <span className="text-[var(--text-secondary)]">Total de vos comptes</span>
              <strong className="text-[var(--green)]">{formatEur(summary.totalNetWorth)}</strong>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
              <div
                style={{ width: `${Math.round((summary.totalNetWorth / liquidVsDebtMax) * 100)}%` }}
                className="h-full rounded-full bg-[var(--green)]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between tabular-nums">
              <span className="text-[var(--text-secondary)]">Engagements & dettes restantes (SPF)</span>
              <strong className="text-[var(--gold)]">
                −{formatEur(summary.totalCommitmentsRemaining)}
              </strong>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
              <div
                style={{
                  width: `${Math.round((summary.totalCommitmentsRemaining / liquidVsDebtMax) * 100)}%`,
                }}
                className="h-full rounded-full bg-[var(--gold)]"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
