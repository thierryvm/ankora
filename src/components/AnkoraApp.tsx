"use client";

import { useEffect, useState } from "react";
import {
  LayoutGrid,
  ReceiptText,
  Wallet,
  Landmark,
  Plus,
  Anchor,
} from "lucide-react";
import { OverviewTab } from "./OverviewTab";
import { BillsAndSmoothingTab, type UndoPaidMeta } from "./BillsAndSmoothingTab";
import { AccountsAndExpensesTab } from "./AccountsAndExpensesTab";
import { CommitmentsAndTaxesTab } from "./CommitmentsAndTaxesTab";
import { QuickExpenseSheet } from "./QuickExpenseSheet";
import { ProfileSheet } from "./ProfileSheet";
import type {
  AccountRole,
  BootstrapPayload,
  CommitmentType,
  Frequency,
  RecurringKind,
  ThemeMode,
  TransactionKind,
} from "@/lib/types";

type TabKey = "overview" | "bills" | "accounts" | "commitments";

interface AnkoraAppProps {
  initialData: BootstrapPayload;
}

export function AnkoraApp({ initialData }: AnkoraAppProps) {
  const [data, setData] = useState<BootstrapPayload>(initialData);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [quickOpen, setQuickOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Appliquer le thème sombre / clair sur <html>
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", data.settings.theme);
    document.title = `${data.settings.app_name} — Gestion budgétaire`;
  }, [data.settings.theme, data.settings.app_name]);

  // Enregistrement du Service Worker PWA
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  const mutate = async (url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) => {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) {
      const next = (await res.json()) as BootstrapPayload & { lastActionMeta?: UndoPaidMeta };
      if (next && next.settings) {
        setData(next);
      }
      return { ok: true as const, meta: next?.lastActionMeta ?? null };
    }
    const errBody = await res.json().catch(() => ({ error: "Erreur réseau" }));
    return { ok: false as const, error: errBody.error as string, meta: null };
  };

  const initials = (data.user?.display_name ?? "TH")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const navItems: { id: TabKey; label: string; icon: typeof LayoutGrid }[] = [
    { id: "overview", label: "Accueil", icon: LayoutGrid },
    { id: "bills", label: "Factures", icon: ReceiptText },
    { id: "accounts", label: "Comptes", icon: Wallet },
    { id: "commitments", label: "SPF & Impôts", icon: Landmark },
  ];

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Layout adaptatif : mobile-first centré + barre latérale discrète sur grand écran */}
      <div className="mx-auto flex min-h-dvh max-w-6xl">
        {/* Sidebar Desktop (lg+) */}
        <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 lg:flex">
          <div>
            <div className="flex items-center gap-2.5 px-2 py-1">
              <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-gradient-to-br from-teal-400 to-teal-700 text-white shadow-md shadow-teal-500/20">
                <Anchor className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[17px] font-bold tracking-tight">{data.settings.app_name}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">Budget & Lissage</p>
              </div>
            </div>

            <nav className="mt-7 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-[14px] font-medium transition ${
                      active
                        ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--brand)] py-3 text-[14px] font-semibold text-white shadow-lg shadow-teal-500/20 transition active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" /> Nouvelle dépense
            </button>
          </div>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="flex items-center gap-3 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-left transition hover:bg-[var(--bg-card-hover)]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-teal-700 text-[13px] font-bold text-white">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold">
                {data.user?.display_name ?? "Mon profil"}
              </p>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                Profil & réglages
              </p>
            </div>
          </button>
        </aside>

        {/* Contenu principal mobile-first */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header Apple translucide fixe en haut */}
          <header className="apple-glass sticky top-0 z-30 border-b px-4 py-3 sm:px-6">
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-teal-400 to-teal-700 text-white lg:hidden">
                  <Anchor className="h-4 w-4" />
                </span>
                <div>
                  <h1 className="text-[18px] font-bold leading-tight tracking-tight">
                    {activeTab === "overview"
                      ? data.settings.app_name
                      : activeTab === "bills"
                        ? "Factures & Lissage"
                        : activeTab === "accounts"
                          ? "Comptes & Dépenses"
                          : "Engagements & Impôts"}
                  </h1>
                  {data.storageMode === "memory" && (
                    <p className="text-[11px] text-[var(--gold)]">
                      Mode local · Lancez Docker pour PostgreSQL
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label="Ouvrir le profil"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-teal-700 text-[13px] font-bold text-white shadow-sm transition active:scale-95"
              >
                {initials}
              </button>
            </div>
          </header>

          {/* Zone scrollable */}
          <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-28 pt-4 sm:px-6 lg:pb-10">
            {activeTab === "overview" && (
              <OverviewTab
                data={data}
                onOpenQuickExpense={() => setQuickOpen(true)}
                onNavigate={setActiveTab}
                onExecuteTransfer={async (payload) => {
                  await mutate("/api/transactions", "POST", {
                    title: payload.title,
                    amount: payload.amount,
                    kind: "transfer",
                    account_id: payload.fromAccountId,
                    to_account_id: payload.toAccountId,
                    category: payload.isProvision ? "Provisions & Épargne" : "Vie courante",
                    is_provision_transfer: payload.isProvision,
                    fund_all_provisions: payload.fundAllProvisions,
                    notes: payload.notes,
                  });
                }}
              />
            )}

            {activeTab === "bills" && (
              <BillsAndSmoothingTab
                data={data}
                onToggleRecurringPaid={async (id, yearMonth) => {
                  await mutate("/api/recurring", "PATCH", {
                    id,
                    action: "toggle_month_paid",
                    year_month: yearMonth,
                  });
                }}
                onToggleCommitmentPaid={async (id, yearMonth) => {
                  await mutate("/api/commitments", "PATCH", {
                    id,
                    action: "toggle_month_paid",
                    year_month: yearMonth,
                  });
                }}
                onFundProvisionMonth={async (id) => {
                  await mutate("/api/recurring", "PATCH", { id, action: "fund_month" });
                }}
                onUnfundProvisionMonth={async (id) => {
                  await mutate("/api/recurring", "PATCH", { id, action: "unfund_month" });
                }}
                onMarkProvisionPaid={async (id) => {
                  const res = await mutate("/api/recurring", "PATCH", { id, action: "mark_paid" });
                  return res.meta;
                }}
                onUndoMarkProvisionPaid={async (meta) => {
                  await mutate("/api/recurring", "PATCH", {
                    id: meta.itemId,
                    action: "undo_mark_paid",
                    restore_provisioned: meta.previousProvisioned,
                    restore_due_date: meta.previousDueDate,
                    undo_transaction_id: meta.createdTransactionId,
                  });
                }}
                onUpdateRecurring={async (payload) => {
                  await mutate("/api/recurring", "PATCH", {
                    action: "update",
                    ...payload,
                  });
                }}
                onCreateRecurring={async (payload: {
                  title: string;
                  kind: RecurringKind;
                  amount: number;
                  frequency: Frequency;
                  account_id: string | null;
                  provision_account_id: string | null;
                  provisioned_so_far: number;
                  due_day: number;
                  next_due_date: string | null;
                  category: string;
                  tax_category: string | null;
                  notes: string;
                }) => {
                  await mutate("/api/recurring", "POST", payload);
                }}
                onDeleteRecurring={async (id) => {
                  await mutate(`/api/recurring?id=${encodeURIComponent(id)}`, "DELETE");
                }}
              />
            )}

            {activeTab === "accounts" && (
              <AccountsAndExpensesTab
                data={data}
                onOpenQuickExpense={() => setQuickOpen(true)}
                onCreateAccount={async (payload: {
                  name: string;
                  role: AccountRole;
                  institution: string;
                  balance: number;
                  color: string;
                }) => {
                  await mutate("/api/accounts", "POST", payload);
                }}
                onUpdateAccount={async (payload) => {
                  await mutate("/api/accounts", "PATCH", payload);
                }}
                onDeleteAccount={async (id) => {
                  await mutate(`/api/accounts?id=${encodeURIComponent(id)}`, "DELETE");
                }}
                onDeleteTransaction={async (id) => {
                  await mutate(`/api/transactions?id=${encodeURIComponent(id)}`, "DELETE");
                }}
                onBulkImportCsv={async (accountId, items) => {
                  await mutate("/api/transactions", "POST", {
                    bulk: true,
                    account_id: accountId,
                    items,
                  });
                }}
              />
            )}

            {activeTab === "commitments" && (
              <CommitmentsAndTaxesTab
                data={data}
                onPayInstallment={async (id, amount) => {
                  await mutate("/api/commitments", "PATCH", {
                    id,
                    action: "pay_installment",
                    payment_amount: amount,
                  });
                }}
                onRenegotiate={async (payload) => {
                  await mutate("/api/commitments", "PATCH", {
                    action: "renegotiate",
                    ...payload,
                  });
                }}
                onCreateCommitment={async (payload: {
                  title: string;
                  creditor: string;
                  commitment_type: CommitmentType;
                  total_initial: number;
                  remaining_balance: number;
                  account_id: string | null;
                  tax_category: string | null;
                  renegotiable: boolean;
                  review_date: string | null;
                  notes: string;
                  phases: {
                    label: string;
                    monthly_amount: number;
                    months_count: number;
                    months_paid: number;
                    start_date: string | null;
                    is_balloon_balance: boolean;
                  }[];
                }) => {
                  await mutate("/api/commitments", "POST", payload);
                }}
                onDeleteCommitment={async (id) => {
                  await mutate(`/api/commitments?id=${encodeURIComponent(id)}`, "DELETE");
                }}
              />
            )}
          </main>
        </div>
      </div>

      {/* Barre de navigation flottante Apple iOS (mobile & tablette) */}
      <nav className="apple-glass fixed inset-x-0 bottom-0 z-40 border-t px-2 pt-2 safe-pb lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-center">
          {navItems.slice(0, 2).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium transition ${
                  active ? "text-[var(--brand-strong)]" : "text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* Bouton central + (Encodage rapide intelligent) */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              aria-label="Nouvelle dépense"
              className="-mt-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand)] text-white shadow-lg shadow-teal-500/35 transition active:scale-90"
            >
              <Plus className="h-6 w-6 stroke-[2.5]" />
            </button>
          </div>

          {navItems.slice(2).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium transition ${
                  active ? "text-[var(--brand-strong)]" : "text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* BottomSheet encodage rapide intelligent */}
      <QuickExpenseSheet
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        accounts={data.accounts}
        onSubmit={async (payload: {
          title: string;
          amount: number;
          kind: TransactionKind;
          account_id: string | null;
          to_account_id: string | null;
          category: string;
          tax_category: string | null;
          receipt_label: string | null;
          occurred_on: string;
          notes: string;
        }) => {
          await mutate("/api/transactions", "POST", payload);
        }}
      />

      {/* BottomSheet Profil, Sécurité & Réglages */}
      <ProfileSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        data={data}
        onUpdateSettings={async (patch: {
          app_name?: string;
          theme?: ThemeMode;
          savings_target_mode?: "fixed" | "percent";
          savings_target_amount?: number;
          savings_target_percent?: number;
        }) => {
          await mutate("/api/settings", "PATCH", patch);
        }}
        onUpdateProfile={async (patch) => {
          await mutate("/api/auth", "POST", { action: "update_profile", ...patch });
        }}
        onAuthAction={async (payload) => {
          const res = await mutate("/api/auth", "POST", payload);
          return res.ok ? {} : { error: res.error };
        }}
        onCreateAccount={async (payload) => {
          await mutate("/api/accounts", "POST", payload);
        }}
        onDeleteAccount={async (id) => {
          await mutate(`/api/accounts?id=${encodeURIComponent(id)}`, "DELETE");
        }}
      />
    </div>
  );
}
