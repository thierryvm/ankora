"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutGrid,
  ReceiptText,
  Wallet,
  Landmark,
  Plus,
  CheckCircle2,
  RotateCcw,
  HelpCircle,
  Bell,
  AlertCircle,
  WifiOff,
  RefreshCw,
  CreditCard,
} from "lucide-react";
import { formatEur } from "@/lib/budget";
import {
  applyOptimisticMutation,
  clearAllOfflineData,
  createRequestId,
  sendChange,
  describeOfflineOp,
  enqueueOfflineOp,
  getOfflineQueue,
  isQueueableOfflineRoute,
  removeOfflineOp,
  saveOfflineSnapshot,
} from "@/lib/offline-sync";
import Link from "next/link";
import { AnkoraLogoMark } from "./AnkoraLogo";
import { UserAvatar } from "./UserAvatar";
import { provisionsUndoQuery, repatriationUndoQuery } from "@/lib/transfer-undo";
import { OverviewTab, type TransferResultMeta } from "./OverviewTab";
import {
  BillsAndSmoothingTab,
  type ToggleBillSyncMeta,
  type UndoPaidMeta,
} from "./BillsAndSmoothingTab";
import {
  AccountsAndExpensesTab,
  type CsvImportResultMeta,
} from "./AccountsAndExpensesTab";
import {
  CommitmentsAndTaxesTab,
  type UndoInstallmentMeta,
} from "./CommitmentsAndTaxesTab";
import { QuickExpenseSheet, type QuickExpensePreset } from "./QuickExpenseSheet";
import { SavingsSheet } from "./SavingsSheet";
import { ProfileSheet } from "./ProfileSheet";
import { InteractiveGuideSheet } from "./InteractiveGuideSheet";
import { OnboardingWizardModal } from "./OnboardingWizardModal";
import {
  NotificationCenterSheet,
  buildSmartNotifications,
} from "./NotificationCenterSheet";
import { useReadNotifications } from "./useReadNotifications";
import { LiquidGlassDock } from "./LiquidGlassDock";
import type {
  BootstrapPayload,
  CommitmentType,
  Frequency,
  RecurringKind,
  SavingsMode,
  ThemeMode,
  TransactionKind,
} from "@/lib/types";

type TabKey = "overview" | "bills" | "accounts" | "commitments";
type NavTabId = TabKey | "expenses";

interface AnkoraAppProps {
  initialData: BootstrapPayload;
}

export function AnkoraApp({ initialData }: AnkoraAppProps) {
  const [data, setData] = useState<BootstrapPayload>(initialData);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [accountsSubView, setAccountsSubView] = useState<"accounts" | "history">("accounts");
  const navHydratedRef = useRef(false);
  const pendingScrollIdRef = useRef<string | null>(null);
  const [scrollSignal, setScrollSignal] = useState(0);
  const [forceMonthlySignal, setForceMonthlySignal] = useState(0);
  const [transferMetaByKey, setTransferMetaByKey] = useState<Record<string, TransferResultMeta>>({});
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickPreset, setQuickPreset] = useState<QuickExpensePreset | null>(null);
  const openQuickExpense = () => {
    setQuickPreset(null);
    setQuickOpen(true);
  };
  const openQuickExpenseWithPreset = (preset: QuickExpensePreset) => {
    setQuickPreset(preset);
    setQuickOpen(true);
  };
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [savingsOpen, setSavingsOpen] = useState(false);
  const [profileInitialTab, setProfileInitialTab] = useState<
    "profile" | "accounts" | "app" | "security" | "feedback"
  >("profile");
  const [guideOpen, setGuideOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [offlineInfoToast, setOfflineInfoToast] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [syncingOffline, setSyncingOffline] = useState<boolean>(false);
  const [recentTxToast, setRecentTxToast] = useState<{
    id: string;
    label: string;
    /** What the server needs to put the provision gauges back as they were. */
    undoQuery?: string;
  } | null>(null);

  // Défilement fluide + mise en évidence temporaire vers la section cible (ex. depuis une notification)
  useEffect(() => {
    const targetId = pendingScrollIdRef.current;
    if (!targetId) return;
    let highlightTimer: ReturnType<typeof setTimeout> | null = null;
    const rafTimer = setTimeout(() => {
      const el = document.getElementById(targetId);
      if (!el) return;
      pendingScrollIdRef.current = null;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      el.classList.add(
        "ring-2",
        "ring-[var(--brand)]",
        "ring-offset-2",
        "ring-offset-[var(--bg-canvas)]"
      );
      highlightTimer = setTimeout(() => {
        el.classList.remove(
          "ring-2",
          "ring-[var(--brand)]",
          "ring-offset-2",
          "ring-offset-[var(--bg-canvas)]"
        );
      }, 2200);
    }, 120);
    return () => {
      clearTimeout(rafTimer);
      if (highlightTimer) clearTimeout(highlightTimer);
    };
  }, [activeTab, accountsSubView, scrollSignal]);

  const handleSmartNavigate = (
    tab: TabKey,
    options?: { scrollToId?: string; accountsSubView?: "accounts" | "history" }
  ) => {
    if (options?.accountsSubView) {
      setAccountsSubView(options.accountsSubView);
    }
    if (tab === "overview" && options?.scrollToId === "section-plan-virements") {
      setForceMonthlySignal((n) => n + 1);
    }
    if (options?.scrollToId) {
      pendingScrollIdRef.current = options.scrollToId;
      setScrollSignal((n) => n + 1);
    }
    setActiveTab(tab);
  };

  const [sundayRecap, setSundayRecap] = useState(false);
  const changeSundayRecap = (enabled: boolean) => {
    setSundayRecap(enabled);
    try {
      window.localStorage.setItem("ankora_sunday_ritual_v1", enabled ? "on" : "off");
    } catch {
      // Ignore
    }
  };

  // Charger le choix du bilan du dimanche et les virements annulables de la session
  useEffect(() => {
    try {
      setSundayRecap(window.localStorage.getItem("ankora_sunday_ritual_v1") !== "off");
      const savedTransfers = window.sessionStorage.getItem("ankora_recent_transfers_v1");
      if (savedTransfers) {
        const parsed = JSON.parse(savedTransfers);
        if (parsed && typeof parsed === "object") {
          setTransferMetaByKey(parsed as Record<string, TransferResultMeta>);
        }
      }
    } catch {
      // Ignore
    }
    // Restaurer l'onglet actif depuis le hash URL (#comptes, #factures, #depenses, #impots) ou sessionStorage
    try {
      const hash = window.location.hash.replace(/^#/, "").toLowerCase();
      const applyHash = (h: string): boolean => {
        if (h === "factures" || h === "bills") {
          setActiveTab("bills");
          return true;
        }
        if (h === "comptes" || h === "accounts") {
          setActiveTab("accounts");
          setAccountsSubView("accounts");
          return true;
        }
        if (h === "depenses" || h === "history") {
          setActiveTab("accounts");
          setAccountsSubView("history");
          return true;
        }
        if (h === "impots" || h === "commitments") {
          setActiveTab("commitments");
          return true;
        }
        if (h === "accueil" || h === "overview") {
          setActiveTab("overview");
          return true;
        }
        return false;
      };

      if (!applyHash(hash)) {
        const savedTab = window.sessionStorage.getItem("ankora_active_tab_v1") as TabKey | null;
        const savedSub = window.sessionStorage.getItem("ankora_accounts_sub_v1") as
          | "accounts"
          | "history"
          | null;
        if (savedTab && ["overview", "bills", "accounts", "commitments"].includes(savedTab)) {
          setActiveTab(savedTab);
        }
        if (savedSub && ["accounts", "history"].includes(savedSub)) {
          setAccountsSubView(savedSub);
        }
      }
    } catch {
      // Ignore
    } finally {
      navHydratedRef.current = true;
    }

    // Raccourci rapide depuis widget écran verrouillé iPhone/Android (https://ankora.be/?quick=1)
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("quick") === "1") {
        setQuickOpen(true);
        sp.delete("quick");
        const clean = sp.toString();
        window.history.replaceState(
          {},
          "",
          `${window.location.pathname}${clean ? `?${clean}` : ""}${window.location.hash}`
        );
      }
    } catch {
      // Ignore
    }
  }, []);

  // Persister l'onglet actif dans sessionStorage et le hash URL pour que F5 reste sur la bonne page
  useEffect(() => {
    if (!navHydratedRef.current) return;
    try {
      window.sessionStorage.setItem("ankora_active_tab_v1", activeTab);
      window.sessionStorage.setItem("ankora_accounts_sub_v1", accountsSubView);
      const nextHash =
        activeTab === "bills"
          ? "#factures"
          : activeTab === "commitments"
            ? "#impots"
            : activeTab === "accounts"
              ? accountsSubView === "history"
                ? "#depenses"
                : "#comptes"
              : "";
      const targetUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
      if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== targetUrl) {
        window.history.replaceState({}, "", targetUrl);
      }
    } catch {
      // Ignore
    }
  }, [activeTab, accountsSubView]);

  const updateTransferMeta = (
    updater: (prev: Record<string, TransferResultMeta>) => Record<string, TransferResultMeta>
  ) => {
    setTransferMetaByKey((prev) => {
      const next = updater(prev);
      try {
        window.sessionStorage.setItem("ankora_recent_transfers_v1", JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const smartNotifications = useMemo(
    () => buildSmartNotifications(data, sundayRecap),
    [data, sundayRecap]
  );
  const { readIds, markRead, showAllAgain } = useReadNotifications(data.readNotificationIds);
  // Only the reminders that still exist: "Tout réafficher (2)" must bring back two of them.
  const dismissedNotifs = useMemo(
    () => smartNotifications.filter((n) => readIds.includes(n.id)).map((n) => n.id),
    [smartNotifications, readIds]
  );
  const unreadNotifCount = smartNotifications.length - dismissedNotifs.length;

  // Auto-fermeture des toasts après 8 secondes
  useEffect(() => {
    if (!recentTxToast) return;
    const t = setTimeout(() => setRecentTxToast(null), 8000);
    return () => clearTimeout(t);
  }, [recentTxToast]);

  useEffect(() => {
    if (!errorToast) return;
    const t = setTimeout(() => setErrorToast(null), 6000);
    return () => clearTimeout(t);
  }, [errorToast]);

  useEffect(() => {
    if (!offlineInfoToast) return;
    const t = setTimeout(() => setOfflineInfoToast(null), 5000);
    return () => clearTimeout(t);
  }, [offlineInfoToast]);

  const userId = data.user?.id ?? "local";

  // Assistant d'onboarding 3 étapes : affiché uniquement au premier lancement d'un espace vierge
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!data.user?.id) return;
    if (data.recurringItems.length > 0 || data.transactions.length > 0) return;
    try {
      const doneKey = `ankora_onboarding_done_v1_${data.user.id}`;
      if (!window.localStorage.getItem(doneKey)) {
        setOnboardingOpen(true);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [data.user?.id, data.recurringItems.length, data.transactions.length]);

  const closeOnboarding = () => {
    setOnboardingOpen(false);
    if (typeof window !== "undefined" && data.user?.id) {
      try {
        window.localStorage.setItem(`ankora_onboarding_done_v1_${data.user.id}`, "1");
      } catch {
        // Ignore
      }
    }
  };

  // Sauvegarde d'un instantané chiffré localement dans IndexedDB pour consultation hors-ligne
  useEffect(() => {
    if (data.user?.id) {
      void saveOfflineSnapshot(data.user.id, data);
    }
  }, [data]);

  // Synchronisation FIFO de la file d'attente hors-ligne dès que le réseau revient
  const flushingRef = useRef(false);
  const flushOfflineQueueRef = useRef<() => Promise<void>>(async () => {});
  flushOfflineQueueRef.current = async () => {
    if (flushingRef.current || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    flushingRef.current = true;
    let synced = 0;
    const refused: string[] = [];
    try {
      const pending = await getOfflineQueue(userId);
      setPendingSyncCount(pending.length);
      if (pending.length === 0) return;
      setSyncingOffline(true);
      for (const op of pending) {
        try {
          const res = await sendChange(op);
          if (res.ok) {
            await removeOfflineOp(op.id);
            synced += 1;
            const next = (await res.json().catch(() => null)) as BootstrapPayload | null;
            if (next && next.settings) {
              setData(next);
            }
          } else if (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429) {
            // Requête définitivement refusée : on la retire pour ne pas bloquer la file, et on le dit
            const refusal = (await res.json().catch(() => null)) as { error?: string } | null;
            refused.push(refusal?.error ? `${op.label} : ${refusal.error}` : op.label);
            await removeOfflineOp(op.id);
          } else {
            break;
          }
        } catch {
          break;
        }
      }
      const remaining = await getOfflineQueue(userId);
      setPendingSyncCount(remaining.length);
      if (synced > 0) {
        setOfflineInfoToast(
          `Synchronisé : ${synced} opération${synced > 1 ? "s" : ""} hors ligne enregistrée${synced > 1 ? "s" : ""}.`
        );
      }
      if (refused.length > 0) {
        setErrorToast(`Non enregistré, à refaire : ${refused.join(" · ")}`);
      }
    } finally {
      flushingRef.current = false;
      setSyncingOffline(false);
    }
  };

  // Suivi réseau en temps réel + reprise automatique (online / visibilitychange / SW Background Sync)
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    void getOfflineQueue(userId).then((q) => {
      setPendingSyncCount(q.length);
      if (q.length > 0 && navigator.onLine) {
        void flushOfflineQueueRef.current();
      }
    });

    const onOnline = () => {
      setIsOnline(true);
      void flushOfflineQueueRef.current();
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "ANKORA_TRIGGER_SYNC") {
        void flushOfflineQueueRef.current();
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMessage);
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      }
    };
  }, [userId]);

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

  // Synchronisation automatique multi-appareils (PC <-> PWA iPhone/Android) au retour sur l'app
  useEffect(() => {
    let lastSyncAt = Date.now();
    let inFlight = false;

    const refreshFromServer = async () => {
      if (inFlight || document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastSyncAt < 3000) return;
      inFlight = true;
      lastSyncAt = now;
      try {
        const res = await fetch("/api/bootstrap", {
          method: "GET",
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        });
        if (!res.ok) return;
        const fresh = (await res.json()) as BootstrapPayload;
        if (fresh && fresh.settings) {
          setData(fresh);
        }
      } catch {
        // Ignorer en cas de micro-coupure réseau
      } finally {
        inFlight = false;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshFromServer();
      }
    };
    const onFocusOrShow = () => {
      void refreshFromServer();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocusOrShow);
    window.addEventListener("pageshow", onFocusOrShow);
    window.addEventListener("online", onFocusOrShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocusOrShow);
      window.removeEventListener("pageshow", onFocusOrShow);
      window.removeEventListener("online", onFocusOrShow);
    };
  }, []);

  // Un double tap envoie deux fois la même demande : la seconde attend la réponse de la première.
  const inFlightRef = useRef(new Map<string, ReturnType<typeof sendMutation>>());
  const mutate = (url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) => {
    const signature = `${method} ${url} ${JSON.stringify(body ?? null)}`;
    const running = inFlightRef.current.get(signature);
    if (running) return running;
    const sent = sendMutation(url, method, body).finally(() => {
      inFlightRef.current.delete(signature);
    });
    inFlightRef.current.set(signature, sent);
    return sent;
  };

  const sendMutation = async (
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: unknown
  ) => {
    // Le même identifiant sert à l'envoi direct et à la file d'attente : jamais compté deux fois.
    const requestId = createRequestId();
    const queueIfOffline = async () => {
      if (!isQueueableOfflineRoute(url, method)) return null;
      const label = describeOfflineOp(url, method, body);
      if (!(await enqueueOfflineOp({ id: requestId, userId, url, method, body, label }))) return null;
      const remaining = await getOfflineQueue(userId);
      setPendingSyncCount(remaining.length);
      setData((prev) => applyOptimisticMutation(prev, url, method, body));
      setOfflineInfoToast(`Enregistré hors ligne : ${label} (synchro auto au retour du réseau).`);
      return { ok: true as const, meta: null };
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const queued = await queueIfOffline();
      if (queued) return queued;
      const msg = "Action indisponible hors connexion. Réessayez une fois reconnecté.";
      setErrorToast(msg);
      return { ok: false as const, error: msg, meta: null };
    }

    try {
      const res = await sendChange({ id: requestId, url, method, body });
      if (res.ok) {
        const next = (await res.json()) as BootstrapPayload & {
          lastActionMeta?:
            | UndoPaidMeta
            | UndoInstallmentMeta
            | TransferResultMeta
            | CsvImportResultMeta;
        };
        if (next && next.settings) {
          setData(next);
        }
        return { ok: true as const, meta: next?.lastActionMeta ?? null };
      }
      const errBody = await res.json().catch(() => ({ error: "Erreur lors de l'enregistrement" }));
      const errMsg = (errBody.error as string) || "Erreur serveur";
      setErrorToast(errMsg);
      return { ok: false as const, error: errMsg, meta: null };
    } catch {
      setIsOnline(false);
      const queued = await queueIfOffline();
      if (queued) return queued;
      const offlineMsg = "Connexion au serveur impossible. Rechargez la page ou réessayez.";
      setErrorToast(offlineMsg);
      return {
        ok: false as const,
        error: offlineMsg,
        meta: null,
      };
    }
  };

  const showBelgianTaxTab =
    data.user?.enabled_modules
      ? Boolean(data.user.enabled_modules.commitments || data.user.enabled_modules.taxes)
      : true;

  useEffect(() => {
    if (!showBelgianTaxTab && activeTab === "commitments") {
      setActiveTab("overview");
    }
  }, [showBelgianTaxTab, activeTab]);

  const navItems: { id: NavTabId; label: string; icon: typeof LayoutGrid }[] = [
    { id: "overview", label: "Accueil", icon: LayoutGrid },
    { id: "bills", label: "Factures", icon: ReceiptText },
    { id: "accounts", label: "Comptes", icon: Wallet },
    showBelgianTaxTab
      ? { id: "commitments", label: "SPF & Impôts", icon: Landmark }
      : { id: "expenses", label: "Dépenses", icon: CreditCard },
  ];

  const activeNavId: NavTabId =
    !showBelgianTaxTab && activeTab === "accounts" && accountsSubView === "history"
      ? "expenses"
      : activeTab;

  const handleSelectNav = (id: NavTabId) => {
    if (id === "expenses") {
      setActiveTab("accounts");
      setAccountsSubView("history");
      return;
    }
    if (id === "accounts") {
      setActiveTab("accounts");
      setAccountsSubView("accounts");
      return;
    }
    setActiveTab(id);
  };

  return (
    <div className="ankora-ambient min-h-dvh text-[var(--text-primary)]">
      {/* Layout adaptatif : mobile-first + vrai cockpit grand écran sur desktop */}
      <div className="flex min-h-dvh w-full">
        {/* Sidebar Desktop épurée (lg+) */}
        <aside className="apple-glass sticky top-0 hidden h-dvh w-64 shrink-0 flex-col justify-between border-r p-5 lg:flex">
          <div>
            <Link
              href="/bienvenue"
              prefetch={false}
              aria-label="Voir la page de présentation d'Ankora"
              className="flex w-full items-center gap-3 rounded-[16px] px-2 py-1 transition hover:bg-[var(--bg-control)] active:scale-[0.99]"
            >
              <AnkoraLogoMark className="h-10 w-10 shrink-0 drop-shadow-[0_6px_14px_rgba(20,184,166,0.35)]" />
              <div>
                <p className="text-[18px] font-bold tracking-tight">{data.settings.app_name}</p>
                <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                  {showBelgianTaxTab ? "Budget · Lissage · Impôts" : "Budget · Lissage · Projection"}
                </p>
              </div>
            </Link>

            <nav className="mt-8 space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNavId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`flex w-full items-center gap-3 rounded-[16px] px-3.5 py-2.5 text-[14px] font-medium transition ${
                      active
                        ? "border border-[var(--brand)]/25 bg-[var(--brand-soft)] text-[var(--brand-strong)] shadow-sm"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-control)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={openQuickExpense}
              className="apple-btn-primary mt-7 flex w-full items-center justify-center gap-2 rounded-[16px] py-3 text-[14px] font-semibold"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" /> Nouvelle opération
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setProfileInitialTab("profile");
              setProfileOpen(true);
            }}
            className="apple-card flex items-center gap-3 p-3 text-left transition hover:border-[var(--border-strong)]"
          >
            <UserAvatar
              name={data.user?.display_name}
              avatarUrl={data.user?.avatar_url}
              size="md"
            />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold">
                {data.user?.display_name ?? "Mon profil"}
              </p>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                Profil, comptes & sécurité
              </p>
            </div>
          </button>
        </aside>

        {/* Contenu principal mobile-first */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header opaque au défilement respectant la Safe Area iOS (encoche / Dynamic Island) */}
          <header className="ankora-sticky-header safe-pt sticky top-0 z-40 px-4 pb-3.5 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
              <Link
                href="/bienvenue"
                prefetch={false}
                aria-label="Voir la page de présentation d'Ankora"
                className="-m-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] transition active:scale-95 lg:hidden"
              >
                <AnkoraLogoMark className="h-9 w-9 drop-shadow-[0_4px_12px_rgba(20,184,166,0.35)]" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("overview");
                  setAccountsSubView("accounts");
                }}
                aria-label="Retour à l'accueil Ankora"
                className="min-w-0 rounded-[14px] text-left transition active:scale-[0.98]"
              >
                <div className="min-w-0">
                  <h1 className="truncate text-[17px] font-bold leading-tight tracking-tight sm:text-[20px]">
                    {activeTab === "overview"
                      ? data.settings.app_name
                      : activeTab === "bills"
                        ? "Factures & Lissage"
                        : activeTab === "accounts"
                          ? accountsSubView === "history"
                            ? "Dépenses par mois"
                            : "Comptes & Projets"
                          : "Engagements & Impôts"}
                  </h1>
                  <p className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                    {!isOnline
                      ? "Mode hors ligne · Saisie locale active"
                      : pendingSyncCount > 0
                        ? `Synchronisation (${pendingSyncCount} en attente)…`
                        : data.storageMode === "memory"
                          ? "Mode local temporaire"
                          : activeTab === "overview"
                            ? `Bonjour ${data.user?.display_name?.split(" ")[0] ?? ""}`
                            : "Synchronisé"}
                  </p>
                </div>
              </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNotifOpen(true)}
                  aria-label="Ouvrir le centre de notifications"
                  title="Centre de notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] text-[var(--text-secondary)] transition hover:text-[var(--brand-strong)] active:scale-95"
                >
                  <Bell className="h-4.5 w-4.5" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[var(--brand)] px-1 text-[10px] font-bold text-white shadow">
                      {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setGuideOpen(true)}
                  aria-label="Ouvrir le guide interactif"
                  title="Guide interactif & Aide"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] text-[var(--text-secondary)] transition hover:text-[var(--brand-strong)] active:scale-95"
                >
                  <HelpCircle className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileInitialTab("profile");
                    setProfileOpen(true);
                  }}
                  aria-label="Ouvrir le profil"
                  className="rounded-full transition active:scale-95"
                >
                  <UserAvatar
                    name={data.user?.display_name}
                    avatarUrl={data.user?.avatar_url}
                    size="sm"
                  />
                </button>
              </div>
            </div>
          </header>

          {/* Bandeau discret Mode Hors-Ligne / File d'attente de synchronisation */}
          {(!isOnline || pendingSyncCount > 0) && (
            <div className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6 lg:px-8">
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[var(--gold)]/35 bg-[var(--gold-soft)] px-3.5 py-2.5 text-[12px] text-[var(--text-primary)]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {!isOnline ? (
                    <WifiOff className="h-4 w-4 shrink-0 text-[var(--gold)]" />
                  ) : (
                    <RefreshCw
                      className={`h-4 w-4 shrink-0 text-[var(--brand-strong)] ${
                        syncingOffline ? "animate-spin" : ""
                      }`}
                    />
                  )}
                  <span className="truncate font-medium">
                    {!isOnline
                      ? pendingSyncCount > 0
                        ? `Hors ligne · ${pendingSyncCount} opération${pendingSyncCount > 1 ? "s" : ""} en attente de synchro`
                        : "Mode hors ligne actif — tes saisies seront synchronisées dès le retour du réseau."
                      : `${pendingSyncCount} opération${pendingSyncCount > 1 ? "s" : ""} hors ligne en attente de synchronisation.`}
                  </span>
                </div>
                {isOnline && pendingSyncCount > 0 && (
                  <button
                    type="button"
                    disabled={syncingOffline}
                    onClick={() => void flushOfflineQueueRef.current()}
                    className="shrink-0 rounded-full bg-[var(--brand)] px-3 py-1 text-[11px] font-semibold text-white transition active:scale-95 disabled:opacity-50"
                  >
                    {syncingOffline ? "Synchro…" : "Synchroniser"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Zone scrollable adaptative mobile -> desktop */}
          <main key={activeTab} className="animate-tab mx-auto w-full max-w-6xl flex-1 px-4 pb-32 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-6">
            {activeTab === "overview" && (
              <OverviewTab
                data={data}
                onOpenQuickExpense={openQuickExpense}
                onOpenSavingsSettings={() => setSavingsOpen(true)}
                onOpenMonthlyHistory={() => {
                  setAccountsSubView("history");
                  setActiveTab("accounts");
                }}
                onSaveBudget={async (payload) => {
                  if (payload.id) {
                    await mutate("/api/budgets", "PATCH", payload);
                  } else {
                    await mutate("/api/budgets", "POST", payload);
                  }
                }}
                onDeleteBudget={async (id) => {
                  await mutate(`/api/budgets?id=${encodeURIComponent(id)}`, "DELETE");
                }}
                transferMetaByKey={transferMetaByKey}
                onTransferMetaChange={updateTransferMeta}
                onNavigate={setActiveTab}
                forceMonthlySignal={forceMonthlySignal}
                onExecuteTransfer={async (payload) => {
                  const res = await mutate("/api/transactions", "POST", {
                    title: payload.title,
                    amount: payload.amount,
                    kind: "transfer",
                    account_id: payload.fromAccountId,
                    to_account_id: payload.toAccountId,
                    category: payload.isProvision ? "Provisions & Épargne" : "Vie courante",
                    is_provision_transfer: payload.isProvision,
                    fund_all_provisions: payload.fundAllProvisions,
                    repatriate_provision_id: payload.repatriateProvisionId ?? null,
                    notes: payload.notes,
                  });
                  return (res.meta as TransferResultMeta | null) ?? null;
                }}
                onUndoTransfer={async (meta) => {
                  if (!meta.transactionId) return false;
                  const qsParts: string[] = ["undo=1"];
                  if (meta.fundAllProvisions) qsParts.push("unfund=1");
                  const repatriation = repatriationUndoQuery(meta);
                  if (repatriation) qsParts.push(repatriation);
                  const res = await mutate(
                    `/api/transactions?id=${encodeURIComponent(meta.transactionId)}&${qsParts.join("&")}`,
                    "DELETE"
                  );
                  return res.ok;
                }}
              />
            )}

            {activeTab === "bills" && (
              <BillsAndSmoothingTab
                data={data}
                onToggleRecurringPaid={async (id, yearMonth, syncBalance) => {
                  const res = await mutate("/api/recurring", "PATCH", {
                    id,
                    action: "toggle_month_paid",
                    year_month: yearMonth,
                    paid: ![...data.recurringItems, ...(data.trackedLoans ?? [])]
                      .find((item) => item.id === id)
                      ?.paid_months.includes(yearMonth),
                    sync_balance: Boolean(syncBalance),
                  });
                  return (res.meta as ToggleBillSyncMeta | null) ?? null;
                }}
                onToggleCommitmentPaid={async (id, yearMonth) => {
                  await mutate("/api/commitments", "PATCH", {
                    id,
                    action: "toggle_month_paid",
                    year_month: yearMonth,
                    paid: !data.commitments
                      .find((item) => item.id === id)
                      ?.paid_months.includes(yearMonth),
                  });
                }}
                onFundProvisionMonth={async (id) => {
                  await mutate("/api/recurring", "PATCH", { id, action: "fund_month" });
                }}
                onUnfundProvisionMonth={async (id) => {
                  await mutate("/api/recurring", "PATCH", { id, action: "unfund_month" });
                }}
                onMarkProvisionPaid={async (id) => {
                  const res = await mutate("/api/recurring", "PATCH", {
                    id,
                    action: "mark_paid",
                    expected_due_date: data.recurringItems.find((item) => item.id === id)
                      ?.next_due_date,
                  });
                  return (res.meta as UndoPaidMeta | null) ?? null;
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
                onExecuteMonthlyProvisions={async (payload) => {
                  const res = await mutate("/api/transactions", "POST", {
                    title: payload.title,
                    amount: payload.amount,
                    kind: "transfer",
                    account_id: payload.fromAccountId,
                    to_account_id: payload.toAccountId,
                    category: "Provisions & Épargne",
                    is_provision_transfer: true,
                    fund_all_provisions: false,
                    fund_provision_ids: payload.fundProvisionIds,
                    repatriate_provision_ids: payload.repatriateProvisionIds,
                    skip_balance_update: Boolean(payload.skipBalanceUpdate),
                    occurred_on: payload.occurredOn,
                    notes: payload.notes,
                  });
                  if (res.ok) {
                    const meta = res.meta as
                      | (TransferResultMeta & {
                          repatriatedSnapshots?: Array<{ id: string; previousProvisioned: number }>;
                        })
                      | null;
                    if (meta?.transactionId) {
                      setRecentTxToast({
                        id: meta.transactionId,
                        label: payload.skipBalanceUpdate
                          ? `${payload.title} · soldes inchangés`
                          : `${payload.title} (${formatEur(payload.amount)})`,
                        undoQuery: provisionsUndoQuery(
                          payload.fundProvisionIds,
                          (meta.repatriatedSnapshots ?? []).map((entry) => ({
                            id: entry.id,
                            amount: entry.previousProvisioned,
                          }))
                        ),
                      });
                    }
                    return meta ?? null;
                  }
                  return null;
                }}
                onUndoMonthlyProvisions={async (payload) => {
                  const query = provisionsUndoQuery(payload.fundIds, payload.repatRestores);
                  const res = await mutate(
                    `/api/transactions?id=${encodeURIComponent(payload.transactionId)}&${query}`,
                    "DELETE"
                  );
                  return res.ok;
                }}
                onUpdateRecurring={async (payload) => {
                  return (await mutate("/api/recurring", "PATCH", {
                    action: "update",
                    ...payload,
                  })).ok;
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
                  loan_end_month: string | null;
                  tracked_only: boolean;
                  category: string;
                  tax_category: string | null;
                  notes: string;
                }) => {
                  return (await mutate("/api/recurring", "POST", payload)).ok;
                }}
                onDeleteRecurring={async (id) => {
                  await mutate(`/api/recurring?id=${encodeURIComponent(id)}`, "DELETE");
                }}
              />
            )}

            {activeTab === "accounts" && (
              <AccountsAndExpensesTab
                data={data}
                initialSubView={accountsSubView}
                onSubViewChange={setAccountsSubView}
                onOpenQuickExpense={openQuickExpense}
                onOpenQuickExpenseWithPreset={openQuickExpenseWithPreset}
                onCreateAccount={async (payload) => {
                  return (await mutate("/api/accounts", "POST", payload)).ok;
                }}
                onUpdateAccount={async (payload) => {
                  return (await mutate("/api/accounts", "PATCH", payload)).ok;
                }}
                onDeleteAccount={async (id) => {
                  await mutate(`/api/accounts?id=${encodeURIComponent(id)}`, "DELETE");
                }}
                onUpdateTransaction={async (payload) => {
                  return (await mutate("/api/transactions", "PATCH", payload)).ok;
                }}
                onDeleteTransaction={async (id) => {
                  await mutate(`/api/transactions?id=${encodeURIComponent(id)}`, "DELETE");
                }}
                onBulkImportCsv={async (accountId, items, options) => {
                  const res = await mutate("/api/transactions", "POST", {
                    bulk: true,
                    account_id: accountId,
                    update_balance: options?.updateBalance ?? true,
                    source: options?.source ?? "csv",
                    items,
                  });
                  return (res.meta as CsvImportResultMeta | null) ?? null;
                }}
                onSaveGoal={async (payload) => {
                  if (payload.id) {
                    return (await mutate("/api/goals", "PATCH", { action: "update", ...payload })).ok;
                  }
                  return (await mutate("/api/goals", "POST", payload)).ok;
                }}
                onContributeGoal={async (id, delta) => {
                  await mutate("/api/goals", "PATCH", {
                    id,
                    action: "contribute",
                    delta,
                  });
                }}
                onDeleteGoal={async (id) => {
                  await mutate(`/api/goals?id=${encodeURIComponent(id)}`, "DELETE");
                }}
              />
            )}

            {activeTab === "commitments" && (
              <CommitmentsAndTaxesTab
                data={data}
                onOpenBills={() => setActiveTab("bills")}
                onOpenQuickExpense={() =>
                  openQuickExpenseWithPreset({ kind: "expense", taxDocument: true })
                }
                onPayInstallment={async (id, amount) => {
                  const res = await mutate("/api/commitments", "PATCH", {
                    id,
                    action: "pay_installment",
                    payment_amount: amount,
                    expected_remaining_balance: data.commitments.find((item) => item.id === id)
                      ?.remaining_balance,
                  });
                  return (res.meta as UndoInstallmentMeta | null) ?? null;
                }}
                onUnpayInstallment={async (payload) => {
                  await mutate("/api/commitments", "PATCH", {
                    action: "unpay_installment",
                    ...payload,
                  });
                }}
                onUpdateCommitment={async (payload) => {
                  return (await mutate("/api/commitments", "PATCH", {
                    action: "update",
                    ...payload,
                  })).ok;
                }}
                onRenegotiate={async (payload) => {
                  return (await mutate("/api/commitments", "PATCH", {
                    action: "renegotiate",
                    ...payload,
                  })).ok;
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
                  return (await mutate("/api/commitments", "POST", payload)).ok;
                }}
                onDeleteCommitment={async (id) => {
                  await mutate(`/api/commitments?id=${encodeURIComponent(id)}`, "DELETE");
                }}
              />
            )}
          </main>
        </div>
      </div>

      {/* Toast d'information synchronisation hors-ligne */}
      {offlineInfoToast && !errorToast && !recentTxToast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 px-4 lg:bottom-6">
          <div className="apple-glass pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-3 rounded-[18px] border border-[var(--brand)]/40 px-4 py-3 shadow-2xl">
            <div className="flex min-w-0 items-center gap-2.5">
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[var(--brand-strong)]" />
              <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                {offlineInfoToast}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOfflineInfoToast(null)}
              className="rounded-full px-2 py-0.5 text-[11.5px] font-semibold text-[var(--text-muted)]"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Toast d'erreur global */}
      {errorToast && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-50 px-4">
          <div className="apple-glass pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-3 rounded-[18px] border border-[var(--red)]/40 px-4 py-3 shadow-2xl">
            <div className="flex min-w-0 items-center gap-2.5">
              <AlertCircle className="h-4.5 w-4.5 shrink-0 text-[var(--red)]" />
              <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">{errorToast}</p>
            </div>
            <button
              type="button"
              onClick={() => setErrorToast(null)}
              className="rounded-full px-2 py-0.5 text-[11.5px] font-semibold text-[var(--text-muted)]"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Toast confirmation immédiate + Annuler pour chaque opération saisie */}
      {recentTxToast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 px-4 lg:bottom-6">
          <div className="apple-glass pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-3 rounded-[20px] border border-emerald-500/35 px-4 py-3 shadow-2xl">
            <div className="flex min-w-0 items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                {recentTxToast.label}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setRecentTxToast(null);
                  setActiveTab("accounts");
                  setAccountsSubView("history");
                }}
                className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] transition active:scale-95"
              >
                Voir
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { id, undoQuery } = recentTxToast;
                  setRecentTxToast(null);
                  await mutate(
                    `/api/transactions?id=${encodeURIComponent(id)}${undoQuery ? `&${undoQuery}` : ""}`,
                    "DELETE"
                  );
                }}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1.5 text-[12px] font-semibold text-emerald-400 transition active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dock flottant iOS 26 Liquid Glass avec effet loupe glissante au doigt */}
      <LiquidGlassDock
        items={navItems}
        activeTab={activeNavId}
        onSelectTab={handleSelectNav}
        onQuickAdd={openQuickExpense}
      />

      {/* BottomSheet encodage rapide intelligent */}
      <QuickExpenseSheet
        open={quickOpen}
        onClose={() => {
          setQuickOpen(false);
          setQuickPreset(null);
        }}
        accounts={data.accounts}
        transactions={data.transactions}
        initialPreset={quickPreset}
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
          const res = await mutate("/api/transactions", "POST", payload);
          if (res.ok) {
            const meta = res.meta as TransferResultMeta | null;
            const sign = payload.kind === "income" ? "+" : payload.kind === "expense" ? "−" : "";
            const accName = data.accounts.find((a) => a.id === payload.account_id)?.name;
            if (meta?.transactionId) {
              setRecentTxToast({
                id: meta.transactionId,
                label: `${payload.title} (${sign}${formatEur(payload.amount)})${accName ? ` · ${accName}` : ""}`,
              });
            }
          }
          return res.ok ? { ok: true } : { ok: false, error: res.error };
        }}
      />

      {/* BottomSheet Centre de notifications intelligent */}
      <NotificationCenterSheet
        sundayRitualEnabled={sundayRecap}
        onSundayRitualChange={changeSundayRecap}
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        data={data}
        notifications={smartNotifications}
        dismissedIds={dismissedNotifs}
        onDismiss={markRead}
        onResetDismissed={showAllAgain}
        onRepatriate={async (payload) => {
          const res = await mutate("/api/transactions", "POST", {
            title: payload.title,
            amount: payload.amount,
            kind: "transfer",
            account_id: payload.fromAccountId,
            to_account_id: payload.toAccountId,
            category: "Virement interne",
            is_provision_transfer: false,
            fund_all_provisions: false,
            repatriate_provision_id: payload.provisionId ?? null,
            notes: payload.notes,
          });
          if (res.ok) {
            const meta = res.meta as TransferResultMeta | null;
            if (meta?.transactionId) {
              setRecentTxToast({
                id: meta.transactionId,
                label: `${payload.title} (${formatEur(payload.amount)})`,
                undoQuery: repatriationUndoQuery(meta),
              });
            }
          }
          return res.ok;
        }}
        onNavigateTab={(tab, options) => handleSmartNavigate(tab, options)}
        onOpenFeedback={() => {
          setProfileInitialTab("feedback");
          setProfileOpen(true);
        }}
      />

      {/* Assistant d'onboarding rapide en 3 étapes (nouveaux espaces vierges) */}
      <OnboardingWizardModal
        open={onboardingOpen}
        accounts={data.accounts}
        onClose={closeOnboarding}
        onCreateRecurring={async (payload) => {
          return (await mutate("/api/recurring", "POST", payload)).ok;
        }}
      />

      {/* BottomSheet Guide interactif & Aide */}
      <InteractiveGuideSheet
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onNavigateTab={(tab) => setActiveTab(tab)}
        onOpenQuickExpense={() => setQuickOpen(true)}
      />

      {/* BottomSheet Profil, Sécurité & Réglages */}
      <SavingsSheet
        open={savingsOpen}
        onClose={() => setSavingsOpen(false)}
        data={data}
        onSave={async (patch) => (await mutate("/api/settings", "PATCH", patch)).ok}
      />

      <ProfileSheet
        open={profileOpen}
        initialSubTab={profileInitialTab}
        currentScreenLabel={
          activeTab === "overview"
            ? "Accueil"
            : activeTab === "bills"
              ? "Factures & Lissage"
              : activeTab === "accounts"
                ? accountsSubView === "history"
                  ? "Dépenses par mois"
                  : "Comptes & Projets"
                : "SPF & Impôts"
        }
        onClose={() => setProfileOpen(false)}
        onOpenGuide={() => {
          setProfileOpen(false);
          setGuideOpen(true);
        }}
        data={data}
        onUpdateSettings={async (patch: {
          app_name?: string;
          theme?: ThemeMode;
          savings_target_mode?: SavingsMode;
          savings_target_amount?: number;
          savings_target_percent?: number;
          living_floor_amount?: number;
        }) => {
          return (await mutate("/api/settings", "PATCH", patch)).ok;
        }}
        onUpdateProfile={async (patch) => {
          const result = await mutate("/api/auth", "POST", { action: "update_profile", ...patch });
          return result.ok;
        }}
        onAuthAction={async (payload) => {
          try {
            if (payload.action === "logout") {
              // La déconnexion vide l'appareil : envoyer d'abord ce qui attend encore.
              await flushOfflineQueueRef.current();
              const waiting = (await getOfflineQueue(userId)).length;
              const confirmed =
                waiting === 0 ||
                window.confirm(
                  `${waiting} opération(s) hors ligne ne sont pas encore enregistrées et seront perdues. Se déconnecter quand même ?`
                );
              if (!confirmed) return {};
            }
            const res = await fetch("/api/auth", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
              const errMsg = (json.error as string) || "Erreur d'authentification";
              setErrorToast(errMsg);
              return { error: errMsg };
            }
            if (json.requires2fa && json.challengeToken) {
              return {
                requires2fa: true,
                challengeToken: String(json.challengeToken),
                email: typeof json.email === "string" ? json.email : undefined,
              };
            }
            if (payload.action === "logout") {
              await clearAllOfflineData();
            }
            if (
              payload.action === "logout" ||
              payload.action === "login" ||
              payload.action === "register" ||
              payload.action === "verify_2fa"
            ) {
              window.location.href = "/";
            }
            return {};
          } catch {
            const offlineMsg = "Connexion au serveur impossible. Rechargez la page ou réessayez.";
            setErrorToast(offlineMsg);
            return { error: offlineMsg };
          }
        }}
        onBootstrapUpdated={(next) => setData(next)}
        onCreateAccount={async (payload) => {
          return (await mutate("/api/accounts", "POST", payload)).ok;
        }}
        onUpdateAccount={async (payload) => {
          return (await mutate("/api/accounts", "PATCH", payload)).ok;
        }}
        onDeleteAccount={async (id) => {
          await mutate(`/api/accounts?id=${encodeURIComponent(id)}`, "DELETE");
        }}
        onCreateFeedback={async (payload) => {
          return (await mutate("/api/feedback", "POST", payload)).ok;
        }}
        onUpdateFeedback={async (payload) => {
          return (await mutate("/api/feedback", "PATCH", payload)).ok;
        }}
        onDeleteFeedback={async (id) => {
          await mutate(`/api/feedback?id=${encodeURIComponent(id)}`, "DELETE");
        }}
      />
    </div>
  );
}
