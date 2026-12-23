"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  ArrowDownLeft,
  CalendarClock,
  CheckCircle2,
  Check,
  Smartphone,
  Sparkles,
  PiggyBank,
  ReceiptText,
  MessageSquarePlus,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { findDoubleDebts } from "@/lib/double-debt";
import { computeLivePosition } from "@/lib/live-position";
import {
  computeMonthlySummary,
  computeUpcomingAlerts,
  formatEur,
  formatShortDate,
  getLocalIsoDate,
  getLocalYearMonth,
  isDailyLivingExpense,
  round2,
} from "@/lib/budget";
import type { BootstrapPayload } from "@/lib/types";

export interface SmartNotificationItem {
  id: string;
  priority: "urgent" | "soon" | "info";
  kind: "repatriate" | "commitment" | "bill_due" | "savings" | "feedback";
  title: string;
  message: string;
  amount?: number;
  dueLabel?: string;
  actionLabel?: string;
  repatriatePayload?: {
    title: string;
    amount: number;
    provisionId?: string | null;
    notes: string;
  };
  navigateTab?: "overview" | "bills" | "accounts" | "commitments";
  scrollToId?: string;
  accountsSubView?: "accounts" | "history";
  secondaryActionLabel?: string;
  secondaryNavigateTab?: "overview" | "bills" | "accounts" | "commitments";
  secondaryScrollToId?: string;
  openFeedbackTab?: boolean;
}

/** The Sunday summary promised by the switch in this window. */
function buildSundayRecap(data: BootstrapPayload, today: Date): SmartNotificationItem {
  const from = new Date(today);
  from.setDate(today.getDate() - 6);
  const fromIso = getLocalIsoDate(from);
  const todayIso = getLocalIsoDate(today);
  const spent = data.transactions
    .filter((t) => t.occurred_on >= fromIso && t.occurred_on <= todayIso)
    .filter((t) => isDailyLivingExpense(t, data.recurringItems, data.commitments))
    .reduce((sum, t) => sum + t.amount, 0);
  const { totalRealAvailable } = computeLivePosition(data, getLocalYearMonth(today));
  return {
    id: `notif-sunday-${todayIso}`,
    priority: "info",
    kind: "savings",
    title: "Ton bilan du dimanche",
    message: `Tu as dépensé ${formatEur(spent)} au quotidien ces 7 derniers jours. Il te reste ${formatEur(totalRealAvailable)} une fois les factures du mois payées.`,
    dueLabel: "Dimanche",
    navigateTab: "overview",
    actionLabel: "Voir l'accueil",
  };
}

export function buildSmartNotifications(
  data: BootstrapPayload,
  sundayRecap = false,
  today: Date = new Date()
): SmartNotificationItem[] {
  const items: SmartNotificationItem[] = [];
  const summary = computeMonthlySummary(
    data.settings,
    data.accounts,
    data.recurringItems,
    data.commitments
  );
  const alerts = computeUpcomingAlerts(data.recurringItems, data.commitments);
  const savingsAcc = data.accounts.find((a) => a.role === "savings");
  const mainAcc = data.accounts.find((a) => a.role === "main");
  const currentYm = getLocalYearMonth();
  const todayDay = new Date().getDate();

  // 1. Rapatriements lissés & révisions d'engagements (SPF)
  for (const a of alerts) {
    const dueLabel =
      a.daysUntil <= 0
        ? "Imminent"
        : a.daysUntil === 1
          ? "Demain"
          : `Dans ${a.daysUntil} j · ${formatShortDate(a.dueDate)}`;

    if (a.kind === "smoothed_due") {
      items.push({
        id: `notif-${a.id}`,
        priority: a.daysUntil <= 15 ? "urgent" : "soon",
        kind: "repatriate",
        title: `Rapatrier pour ${a.title}`,
        message: `N'oublie pas de rapatrier ${formatEur(a.amount)} de ${savingsAcc?.name ?? "ton épargne"} vers ${mainAcc?.name ?? "ton compte principal"} avant le ${formatShortDate(a.dueDate)}.`,
        amount: a.amount,
        dueLabel,
        actionLabel: `Rapatrier ${formatEur(a.amount)}`,
        repatriatePayload: {
          title: `Rapatriement provision · ${a.title}`,
          amount: a.amount,
          provisionId: a.id.startsWith("due-") ? a.id.slice(4) : null,
          notes: `Préparation échéance du ${formatShortDate(a.dueDate)}`,
        },
      });
    } else {
      items.push({
        id: `notif-${a.id}`,
        priority: a.daysUntil <= 30 ? "urgent" : "soon",
        kind: "commitment",
        title: a.title,
        message: a.message,
        amount: a.amount,
        dueLabel,
        actionLabel: "Voir l'engagement",
        navigateTab: "commitments",
      });
    }
  }

  // 2. Factures fixes du mois non encore pointées dont le jour de prélèvement est proche (≤ 5 j ou dépassé)
  for (const bill of data.recurringItems) {
    if (!bill.active || bill.kind !== "fixed_bill") continue;
    if (bill.paid_months.includes(currentYm)) continue;
    const diff = bill.due_day - todayDay;
    if (diff >= -3 && diff <= 5) {
      items.push({
        id: `notif-bill-${bill.id}-${currentYm}`,
        priority: diff <= 1 ? "urgent" : "soon",
        kind: "bill_due",
        title: `Facture à régler · ${bill.title}`,
        message:
          diff < 0
            ? `Prévue le ${bill.due_day} du mois (${formatEur(bill.amount)}). Pense à la pointer dès qu'elle est payée.`
            : diff === 0
              ? `Prélèvement prévu aujourd'hui (${formatEur(bill.amount)}) sur ${mainAcc?.name ?? "ton compte principal"}.`
              : `Prélèvement prévu dans ${diff} jour${diff > 1 ? "s" : ""} (le ${bill.due_day}) pour ${formatEur(bill.amount)}.`,
        amount: bill.amount,
        dueLabel: diff <= 0 ? `Le ${bill.due_day} du mois` : `Dans ${diff} j`,
        actionLabel: "Ouvrir Factures",
        navigateTab: "bills",
        scrollToId: "section-factures-mensuelles",
      });
    }
  }

  // 2b. Dette encodée à la fois en facture et en engagement : retirée deux fois du disponible
  for (const { bill, commitment, amount } of findDoubleDebts(data.recurringItems, data.commitments)) {
    items.push({
      id: `notif-double-${bill.id}-${commitment.id}`,
      priority: "soon",
      kind: "commitment",
      title: `Notée deux fois ? ${commitment.title}`,
      message: `La facture « ${bill.title} » et l'engagement « ${commitment.title} » ont le même montant (${formatEur(amount)} par mois). Si c'est la même dette, garde l'engagement et supprime la facture : sinon, elle est retirée deux fois.`,
      amount,
      dueLabel: "À vérifier",
      actionLabel: "Voir les factures",
      navigateTab: "bills",
      scrollToId: "section-factures-mensuelles",
    });
  }

  // 3. Conseil proactif épargne & coussin mois suivants
  if (summary.proactiveNextMonthTight && summary.proactiveBufferAmount > 0) {
    items.push({
      id: `notif-proactive-${currentYm}`,
      priority: "soon",
      kind: "savings",
      title: summary.proactiveHeadline,
      message: summary.proactiveDetail,
      amount: summary.proactiveBufferAmount,
      dueLabel: "Anticipation 60 j",
      actionLabel: "Voir les provisions",
      navigateTab: "bills",
      scrollToId: "section-provisions-lissees",
      secondaryActionLabel: "Plan du mois",
      secondaryNavigateTab: "overview",
      secondaryScrollToId: "section-plan-virements",
    });
  } else if (summary.recommendedFreeSavings > 0) {
    items.push({
      id: `notif-savings-${currentYm}`,
      priority: "info",
      kind: "savings",
      title: `Épargne conseillée ce mois : ${formatEur(summary.recommendedFreeSavings)}`,
      message: `Après tes charges, il te reste ${formatEur(summary.availableAfterCommitted)}. Tu peux mettre ${formatEur(summary.recommendedFreeSavings)} de côté sans toucher à ton plancher.`,
      amount: summary.recommendedFreeSavings,
      dueLabel: "Conseil mensuel",
      actionLabel: "Voir le plan",
      navigateTab: "overview",
      scrollToId: "section-plan-virements",
    });
  }

  // 3b. Rituel positif du dimanche (bilan hebdomadaire bienveillant)
  const nowDate = new Date();
  const daysInMonth = new Date(nowDate.getFullYear(), nowDate.getMonth() + 1, 0).getDate();
  const livingBudget = summary.recommendedTransferToDaily;
  if (livingBudget > 0) {
    const spentThisMonth = round2(
      data.transactions
        .filter(
          (tx) =>
            tx.occurred_on.startsWith(currentYm) &&
            isDailyLivingExpense(tx, data.recurringItems, data.commitments)
        )
        .reduce((sum, tx) => sum + tx.amount, 0)
    );
    const expectedToday = round2((livingBudget / daysInMonth) * Math.max(1, todayDay));
    const remainingFree = round2(Math.max(0, livingBudget - spentThisMonth));
    const diffPct =
      expectedToday > 0
        ? Math.round(((expectedToday - spentThisMonth) / expectedToday) * 100)
        : 0;
    const weekNumber = Math.ceil(todayDay / 7);
    items.push({
      id: `notif-sunday-ritual-${currentYm}-w${weekNumber}`,
      priority: "info",
      kind: "savings",
      title: "Rituel du dimanche · Bilan de la semaine",
      message:
        diffPct >= 0
          ? `Bravo : tu es ${diffPct} % sous ton rythme prévu et il te reste ${formatEur(remainingFree)} libres pour profiter du mois.`
          : `Point calme de la semaine : il te reste ${formatEur(remainingFree)} libres sur ton budget vie courante (${Math.abs(diffPct)} % au-dessus du rythme moyen).`,
      amount: remainingFree,
      dueLabel: "Bilan hebdo",
      actionLabel: "Voir mes dépenses",
      navigateTab: "accounts",
      accountsSubView: "history",
    });
  }

  // 4. Retours utilisateurs : l'admin reçoit tous les tickets ouverts ; un utilisateur lambda est notifié uniquement quand l'admin lui répond
  const isAdmin = Boolean(data.user?.is_admin);
  const viewerEmail = (data.user?.email || "").trim().toLowerCase();
  const visibleFeedbacks = (data.feedbackItems ?? []).filter((f) => {
    if (isAdmin) return f.status !== "resolved";
    return (
      viewerEmail !== "" &&
      f.user_email.trim().toLowerCase() === viewerEmail &&
      Boolean(f.admin_reply)
    );
  });

  for (const fb of visibleFeedbacks.slice(0, 5)) {
    const kindLabel =
      fb.kind === "bug"
        ? "Bug"
        : fb.kind === "coherence"
          ? "Cohérence UI"
          : fb.kind === "suggestion"
            ? "Idée"
            : "Question";
    items.unshift({
      id: `notif-fb-${fb.id}`,
      priority: fb.kind === "bug" ? "urgent" : "soon",
      kind: "feedback",
      title: isAdmin
        ? `Retour (${kindLabel}) · ${fb.title}`
        : `Réponse à ton retour · ${fb.title}`,
      message: isAdmin
        ? fb.description ||
          `Nouveau message envoyé${fb.user_email ? ` par ${fb.user_email}` : ""}${fb.page_context ? ` depuis ${fb.page_context}` : ""}.`
        : fb.admin_reply,
      dueLabel: isAdmin ? (fb.status === "in_progress" ? "En cours" : "Admin") : "Réponse",
      actionLabel: isAdmin ? "Ouvrir & copier le retour" : "Voir la réponse",
      openFeedbackTab: true,
    });
  }

  if (sundayRecap && today.getDay() === 0) items.push(buildSundayRecap(data, today));

  return items;
}

interface NotificationCenterSheetProps {
  open: boolean;
  onClose: () => void;
  data: BootstrapPayload;
  notifications: SmartNotificationItem[];
  dismissedIds: string[];
  onDismiss: (id: string) => void;
  onResetDismissed: () => void;
  onRepatriate: (payload: {
    title: string;
    amount: number;
    fromAccountId: string | null;
    toAccountId: string | null;
    provisionId?: string | null;
    notes: string;
  }) => Promise<void>;
  onNavigateTab: (
    tab: "overview" | "bills" | "accounts" | "commitments",
    options?: { scrollToId?: string; accountsSubView?: "accounts" | "history" }
  ) => void;
  onOpenFeedback?: () => void;
  sundayRitualEnabled: boolean;
  onSundayRitualChange: (enabled: boolean) => void;
}

export function NotificationCenterSheet({
  open,
  onClose,
  data,
  notifications,
  dismissedIds,
  onDismiss,
  onResetDismissed,
  onRepatriate,
  onNavigateTab,
  onOpenFeedback,
  sundayRitualEnabled,
  onSundayRitualChange,
}: NotificationCenterSheetProps) {
  const [pushState, setPushState] = useState<"unknown" | "unsupported" | "default" | "granted" | "denied">("unknown");
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleSundayRitual = () => {
    const next = !sundayRitualEnabled;
    onSundayRitualChange(next);
    setPushFeedback(
      next
        ? "Rituel du dimanche activé : ton bilan t'attendra ici chaque dimanche."
        : "Rituel du dimanche désactivé."
    );
  };

  const isHttpsOrLocal = useMemo(() => {
    if (typeof window === "undefined") return true;
    return (
      window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1"
    );
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setPushState("unsupported");
      return;
    }
    setPushState(Notification.permission);
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, [open]);

  const activeNotifications = notifications.filter((n) => !dismissedIds.includes(n.id));
  const savingsAcc = data.accounts.find((a) => a.role === "savings");
  const mainAcc = data.accounts.find((a) => a.role === "main");

  const handleEnablePush = async () => {
    setPushFeedback(null);
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushFeedback(
        "Sur iPhone, ajoute Ankora sur l'écran d'accueil en HTTPS pour essayer les notifications."
      );
      return;
    }
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const perm = await Notification.requestPermission();
      setPushState(perm);
      if (perm === "granted") {
        const firstAlert = activeNotifications[0];
        const title = firstAlert ? `Ankora · ${firstAlert.title}` : "Ankora · Essai réussi";
        const body =
          firstAlert?.message ??
          "Les notifications fonctionnent sur cet appareil.";
        if (reg && "showNotification" in reg) {
          await reg.showNotification(title, {
            body,
            icon: "/icon.svg",
            tag: "ankora-test",
          });
        } else {
          new Notification(title, { body, icon: "/icon.svg" });
        }
        setPushFeedback("Un exemple vient d'être envoyé sur cet appareil.");
      } else if (perm === "denied") {
        setPushFeedback(
          "Autorisation refusée dans le navigateur. Tu peux la réactiver dans Réglages → Notifications."
        );
      }
    } catch {
      setPushFeedback(
        "Impossible d'activer les notifications sur ce contexte non sécurisé (HTTP local). Ouvre Ankora en HTTPS."
      );
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Centre de notifications"
      subtitle="Rappels intelligents de rapatriements, factures et échéances"
    >
      <div className="space-y-4">
        {/* Carte activation Push iPhone écran verrouillé */}
        <div className="apple-card border-[var(--brand)]/25 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                <Smartphone className="h-4.5 w-4.5" />
              </span>
              <div>
                <p className="text-[13.5px] font-semibold">
                  Tes rappels sont dans cette cloche
                </p>
                <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-secondary)]">
                  Ils se mettent à jour quand tu ouvres Ankora. L&apos;envoi automatique sur écran
                  verrouillé n&apos;est pas encore disponible, mais tu peux déjà essayer ton appareil.
                </p>
              </div>
            </div>
          </div>

          {!isHttpsOrLocal && (
            <p className="mt-2.5 rounded-[11px] border border-[var(--gold)]/25 bg-[var(--gold-soft)]/50 px-3 py-2 text-[11.5px] leading-snug text-[var(--text-primary)]">
              Info iPhone : en réseau local HTTP, Safari bloque les notifications écran verrouillé par sécurité. Ajoute Ankora à l&apos;écran d&apos;accueil depuis son adresse HTTPS pour les essayer.
            </p>
          )}

          {pushFeedback && (
            <p className="mt-2.5 text-[12px] font-medium text-[var(--brand-strong)]">
              {pushFeedback}
            </p>
          )}

          <button
            type="button"
            onClick={handleEnablePush}
            className="apple-btn-primary mt-3 flex w-full items-center justify-center gap-1.5 rounded-[13px] py-2.5 text-[13px] font-semibold"
          >
            <BellRing className="h-4 w-4" />
            {pushState === "granted"
              ? "Envoyer une notification de test"
              : "Essayer les notifications sur cet appareil"}
          </button>

          {/* Option Rituel positif du dimanche */}
          <div className="mt-3 flex items-center justify-between gap-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                Rituel du dimanche (bilan positif)
              </p>
              <p className="text-[11px] leading-snug text-[var(--text-secondary)]">
                Chaque dimanche dans cette cloche : tes dépenses de la semaine et ton reste libre.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={sundayRitualEnabled}
              aria-label="Activer le rituel positif du dimanche"
              onClick={toggleSundayRitual}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-[var(--border-strong)] transition-colors ${
                sundayRitualEnabled ? "bg-[var(--brand)]" : "bg-[var(--bg-control-strong)]"
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                  sundayRitualEnabled ? "translate-x-[21px]" : "translate-x-[3px]"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Liste des notifications intelligentes */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Rappels actifs ({activeNotifications.length})
            </p>
            {dismissedIds.length > 0 && (
              <button
                type="button"
                onClick={onResetDismissed}
                className="text-[11.5px] font-semibold text-[var(--brand-strong)] hover:underline"
              >
                Tout réafficher ({dismissedIds.length})
              </button>
            )}
          </div>

          {activeNotifications.length === 0 ? (
            <div className="apple-card flex flex-col items-center gap-2 p-6 text-center">
              <CheckCircle2 className="h-8 w-8 text-[var(--green)]" />
              <p className="text-[14px] font-semibold">Tout est sous contrôle</p>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Aucun rapatriement urgent ni facture oubliée à signaler pour le moment.
              </p>
            </div>
          ) : (
            activeNotifications.map((notif) => {
              const Icon =
                notif.kind === "repatriate"
                  ? ArrowDownLeft
                  : notif.kind === "commitment"
                    ? CalendarClock
                    : notif.kind === "bill_due"
                      ? ReceiptText
                      : notif.kind === "savings"
                        ? PiggyBank
                        : notif.kind === "feedback"
                          ? MessageSquarePlus
                          : Bell;

              return (
                <div
                  key={notif.id}
                  className="apple-card space-y-2.5 p-4"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] ${
                          notif.priority === "urgent"
                            ? "bg-[var(--gold-soft)] text-[var(--gold)]"
                            : notif.priority === "soon"
                              ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                              : "bg-[var(--bg-control)] text-[var(--text-secondary)]"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[13.5px] font-semibold">{notif.title}</p>
                          {notif.dueLabel && (
                            <span className="rounded-full bg-[var(--bg-control)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                              {notif.dueLabel}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                          {notif.message}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDismiss(notif.id)}
                      aria-label="Marquer comme lu"
                      title="Marquer comme lu"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-control)] text-[var(--text-muted)] transition hover:text-[var(--green)]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {notif.repatriatePayload ? (
                    <button
                      type="button"
                      disabled={busyId === notif.id}
                      onClick={async () => {
                        setBusyId(notif.id);
                        try {
                          await onRepatriate({
                            title: notif.repatriatePayload!.title,
                            amount: notif.repatriatePayload!.amount,
                            fromAccountId: savingsAcc?.id ?? null,
                            toAccountId: mainAcc?.id ?? null,
                            provisionId: notif.repatriatePayload!.provisionId ?? null,
                            notes: notif.repatriatePayload!.notes,
                          });
                          onDismiss(notif.id);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-[12px] border border-[var(--brand)]/30 bg-[var(--brand-soft)] py-2 text-[12px] font-semibold text-[var(--brand-strong)] transition active:scale-[0.98] disabled:opacity-60"
                    >
                      <ArrowDownLeft className="h-3.5 w-3.5" />
                      {busyId === notif.id ? "Rapatriement..." : notif.actionLabel}
                    </button>
                  ) : notif.openFeedbackTab && onOpenFeedback ? (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenFeedback();
                        onClose();
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-[12px] border border-[var(--brand)]/30 bg-[var(--brand-soft)] py-2 text-[12px] font-semibold text-[var(--brand-strong)] transition active:scale-[0.98]"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      {notif.actionLabel ?? "Consulter le retour"}
                    </button>
                  ) : notif.navigateTab ? (
                    <div className={notif.secondaryNavigateTab ? "grid grid-cols-2 gap-2" : ""}>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateTab(notif.navigateTab!, {
                            scrollToId: notif.scrollToId,
                            accountsSubView: notif.accountsSubView,
                          });
                          onClose();
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-[12px] border border-[var(--brand)]/30 bg-[var(--brand-soft)] py-2 text-[12px] font-semibold text-[var(--brand-strong)] transition hover:border-[var(--brand)] active:scale-[0.98]"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{notif.actionLabel ?? "Consulter"}</span>
                      </button>
                      {notif.secondaryNavigateTab && (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigateTab(notif.secondaryNavigateTab!, {
                              scrollToId: notif.secondaryScrollToId,
                            });
                            onClose();
                          }}
                          className="flex w-full items-center justify-center gap-1.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-control)] py-2 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-[0.98]"
                        >
                          <span className="truncate">{notif.secondaryActionLabel ?? "Plan"}</span>
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
