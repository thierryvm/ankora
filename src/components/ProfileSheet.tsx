"use client";

import { PasswordConfirmField } from "@/components/PasswordConfirmField";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  ShieldCheck,
  KeyRound,
  Moon,
  Sun,
  Database,
  LogOut,
  UserPlus,
  LogIn,
  Sliders,
  CheckCircle2,
  Wallet,
  Plus,
  Pencil,
  Trash2,
  PiggyBank,
  HelpCircle,
  Download,
  FileText,
  ChevronRight,
  Sparkles,
  Cookie,
  Globe,
  MessageSquarePlus,
  Copy,
  Send,
  Share2,
  Check,
  Mail,
  MessageCircle,
  Smartphone,
} from "lucide-react";
import Link from "next/link";
import { BottomSheet } from "./BottomSheet";
import { ConfirmDeleteButton } from "./ConfirmDeleteButton";
import { AvatarCropModal } from "./AvatarCropModal";
import { PasskeySetupCard } from "./PasskeySetupCard";
import { TwoFactorSetupCard } from "./TwoFactorSetupCard";
import { clearAnkoraLocalStorage } from "./CookieResetControls";
import { UserAvatar } from "./UserAvatar";
import { FeedbackKindIcon } from "./CategoryIcon";
import { AppleSelect } from "./AppleSelect";
import { BankColorPicker, detectBankPreset } from "./BankColorPicker";
import { formatIbanLive, validateCardLast4Input, validateIbanInput } from "@/lib/iban";
import { BankLogo } from "./BankLogos";
import { CARD_NETWORK_OPTIONS, CARD_TIER_OPTIONS } from "./BankCardVisual";
import {
  computeAnnualProjection,
  computeMonthlySummary,
  computeRecommendedSavings,
  DEFAULT_LIVING_FLOOR,
  formatEur,
  getLocalIsoDate,
  round2,
  SMART_SAVINGS_RATIO,
} from "@/lib/budget";
import { parseAmount, reportInvalidAmount } from "@/lib/parse-amount";
import type {
  AccountRole,
  BootstrapPayload,
  CardNetwork,
  CardTier,
  FeedbackKind,
  FeedbackStatus,
  SavingsMode,
  ThemeMode,
  UserFeedbackItem,
} from "@/lib/types";

interface ProfileSheetProps {
  open: boolean;
  initialSubTab?: "profile" | "accounts" | "app" | "security" | "feedback";
  currentScreenLabel?: string;
  onClose: () => void;
  onOpenGuide?: () => void;
  data: BootstrapPayload;
  onUpdateSettings: (patch: {
    app_name?: string;
    theme?: ThemeMode;
    savings_target_mode?: SavingsMode;
    savings_target_amount?: number;
    savings_target_percent?: number;
    living_floor_amount?: number;
  }) => Promise<boolean>;
  onUpdateProfile: (patch: {
    display_name?: string;
    email?: string;
    current_password?: string;
    avatar_url?: string | null;
    passkey_enabled?: boolean;
    mfa_enabled?: boolean;
    enabled_modules?: {
      taxes: boolean;
      commitments: boolean;
      lissage: boolean;
      csvImport: boolean;
    };
  }) => Promise<boolean>;
  onAuthAction: (payload: {
    action: "register" | "login" | "logout" | "verify_2fa";
    email?: string;
    display_name?: string;
    password?: string;
    challengeToken?: string;
    code?: string;
  }) => Promise<{ error?: string; requires2fa?: boolean; challengeToken?: string; email?: string }>;
  onBootstrapUpdated?: (next: BootstrapPayload) => void;
  onCreateAccount: (payload: {
    name: string;
    role: AccountRole;
    institution: string;
    balance: number;
    color: string;
    card_network?: CardNetwork;
    card_tier?: CardTier;
    iban?: string;
    card_last4?: string;
  }) => Promise<boolean>;
  onUpdateAccount: (payload: {
    id: string;
    name?: string;
    role?: AccountRole;
    institution?: string;
    balance?: number;
    color?: string;
    card_network?: CardNetwork;
    card_tier?: CardTier;
    iban?: string;
    card_last4?: string;
  }) => Promise<boolean>;
  onDeleteAccount: (id: string) => Promise<void>;
  onCreateFeedback?: (payload: {
    kind: FeedbackKind;
    title: string;
    description: string;
    page_context: string;
    user_email: string;
  }) => Promise<boolean>;
  onUpdateFeedback?: (payload: {
    id: string;
    status?: FeedbackStatus;
    admin_reply?: string;
  }) => Promise<boolean>;
  onDeleteFeedback?: (id: string) => Promise<void>;
}

function AppleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-[var(--border-strong)] transition-colors duration-200 ${
        checked ? "bg-[var(--brand)]" : "bg-[var(--bg-control-strong)]"
      }`}
    >
      <span
        className={`inline-block h-5.5 w-5.5 transform rounded-full bg-white shadow-md transition-transform duration-200 ${
          checked ? "translate-x-[22px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}

const ROLE_LABELS: Record<AccountRole, string> = {
  main: "Principal (rentrées & factures)",
  savings: "Épargne & provisions lissées",
  daily: "Vie courante (compte quotidien)",
  cash: "Portefeuille espèces (argent liquide)",
  other: "Compte secondaire",
};

export function ProfileSheet({
  open,
  initialSubTab = "profile",
  currentScreenLabel = "Accueil",
  onClose,
  onOpenGuide,
  data,
  onUpdateSettings,
  onUpdateProfile,
  onAuthAction,
  onBootstrapUpdated,
  onCreateAccount,
  onUpdateAccount,
  onDeleteAccount,
  onCreateFeedback,
  onUpdateFeedback,
  onDeleteFeedback,
}: ProfileSheetProps) {
  const [subTab, setSubTab] = useState<"profile" | "accounts" | "app" | "security" | "feedback">(
    initialSubTab
  );

  // Formulaire Retours & Support (Bugs, Cohérence UI, Suggestions)
  const [fbKind, setFbKind] = useState<FeedbackKind>("bug");
  const [fbTitle, setFbTitle] = useState("");
  const [fbDesc, setFbDesc] = useState("");
  const [fbContext, setFbContext] = useState(currentScreenLabel);
  const [sendingFb, setSendingFb] = useState(false);
  const [replyDraftById, setReplyDraftById] = useState<Record<string, string>>({});
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);

  // Profil
  const [displayName, setDisplayName] = useState(data.user?.display_name ?? "");
  const [email, setEmail] = useState(data.user?.email ?? "");
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);

  // Ajout / Édition rapide de compte depuis le profil
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [newAccName, setNewAccName] = useState("");
  const [newAccRole, setNewAccRole] = useState<AccountRole>("other");
  const [newAccBank, setNewAccBank] = useState("");
  const [newAccBalance, setNewAccBalance] = useState("0");
  const [newAccColor, setNewAccColor] = useState("#C8102E");
  const [newAccNetwork, setNewAccNetwork] = useState<CardNetwork>("bancontact");
  const [newAccTier, setNewAccTier] = useState<CardTier>("classic");
  const [newAccIban, setNewAccIban] = useState("");
  const [newAccLast4, setNewAccLast4] = useState("");

  // App settings & simulateur d'épargne
  const [savingsMode, setSavingsMode] = useState<SavingsMode>(
    data.settings.savings_target_mode
  );
  const [savingsAmount, setSavingsAmount] = useState(data.settings.savings_target_amount);
  const [savingsPercent, setSavingsPercent] = useState(data.settings.savings_target_percent);
  const [livingFloor, setLivingFloor] = useState(
    Number.isFinite(data.settings.living_floor_amount)
      ? data.settings.living_floor_amount
      : DEFAULT_LIVING_FLOOR
  );

  // The tab only follows an opening: a save or a refresh must not move the user elsewhere.
  useEffect(() => {
    if (open) setSubTab(initialSubTab);
  }, [open, initialSubTab]);

  useEffect(() => {
    if (open) setFbContext(currentScreenLabel);
  }, [open, currentScreenLabel]);

  // Each field follows its own saved value, so a refresh never erases what is being typed.
  const savedName = data.user?.display_name ?? "";
  const savedEmail = data.user?.email ?? "";
  useEffect(() => {
    if (open) setDisplayName(savedName);
  }, [open, savedName]);
  useEffect(() => {
    if (open) setEmail(savedEmail);
  }, [open, savedEmail]);

  const {
    savings_target_mode: savedMode,
    savings_target_amount: savedAmount,
    savings_target_percent: savedPercent,
    living_floor_amount: savedFloor,
  } = data.settings;
  useEffect(() => {
    if (!open) return;
    setSavingsMode(savedMode);
    setSavingsAmount(savedAmount);
    setSavingsPercent(savedPercent);
    setLivingFloor(Number.isFinite(savedFloor) ? savedFloor : DEFAULT_LIVING_FLOOR);
  }, [open, savedMode, savedAmount, savedPercent, savedFloor]);

  // Auth form
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [authEmail, setAuthEmail] = useState("");
  const [authName, setAuthName] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authPending2fa, setAuthPending2fa] = useState<{ challengeToken: string; email: string } | null>(null);
  const [auth2faCode, setAuth2faCode] = useState("");
  const [shareCopied, setShareCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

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

  // Simulation en direct de l'objectif d'épargne
  const savingsPreview = useMemo(() => {
    const maxSafe = Math.max(0, summary.availableAfterCommitted);
    const previewSettings = {
      ...data.settings,
      savings_target_mode: savingsMode,
      savings_target_amount: savingsAmount,
      savings_target_percent: savingsPercent,
      living_floor_amount: livingFloor,
    };
    const effective = computeRecommendedSavings(
      previewSettings,
      summary.monthlyIncome,
      summary.availableAfterCommitted,
      summary.proactiveBufferAmount
    );
    const rawSmart20 = round2(Math.max(0, summary.availableAfterCommitted) * SMART_SAVINGS_RATIO);
    const rawSmartUncapped = Math.max(
      0,
      Math.floor((rawSmart20 + Math.max(0, summary.proactiveBufferAmount)) / 5) * 5
    );
    const cappedByFloor =
      savingsMode === "smart" &&
      summary.availableAfterCommitted > 0 &&
      effective < rawSmartUncapped;
    const annualProjMonths = computeAnnualProjection(
      previewSettings,
      data.recurringItems,
      data.commitments
    );
    const annualProjection = round2(
      annualProjMonths.reduce((s, m) => s + m.freeSavings, 0)
    );
    const planned =
      savingsMode === "smart"
        ? effective
        : savingsMode === "percent"
          ? round2((summary.monthlyIncome * savingsPercent) / 100)
          : round2(savingsAmount);
    const livingLeft = round2(Math.max(0, maxSafe - effective));
    const rate = summary.monthlyIncome > 0 ? round2((effective / summary.monthlyIncome) * 100) : 0;
    return {
      maxSafe,
      planned,
      effective,
      rawSmart20,
      rawSmartUncapped,
      cappedByFloor,
      annualProjection,
      livingLeft,
      rate,
      exceedsBudget: savingsMode !== "smart" && planned > maxSafe,
    };
  }, [
    summary,
    data.settings,
    data.recurringItems,
    data.commitments,
    savingsMode,
    savingsAmount,
    savingsPercent,
    livingFloor,
  ]);

  const handleExportRgpdJson = () => {
    const safeExport = {
      exported_at: new Date().toISOString(),
      app: data.settings.app_name,
      user: data.user,
      settings: data.settings,
      accounts: data.accounts,
      recurring_items: data.recurringItems,
      commitments: data.commitments,
      transactions: data.transactions,
      category_budgets: data.categoryBudgets,
      savings_goals: data.savingsGoals,
      // An administrator also sees other people's messages: they are not part of this export.
      feedback: data.feedbackItems.filter(
        (item) => item.user_email.toLowerCase() === data.user?.email.toLowerCase()
      ),
    };
    const blob = new Blob([JSON.stringify(safeExport, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Ankora_Export_RGPD_${getLocalIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashSaved("Export RGPD téléchargé (JSON)");
  };

  const formatFeedbackForAi = (items: UserFeedbackItem[]) => {
    const kindLabels: Record<FeedbackKind, string> = {
      bug: "Bug",
      suggestion: "Suggestion",
      coherence: "Cohérence UI",
      question: "Question",
    };
    const statusLabels: Record<FeedbackStatus, string> = {
      open: "Reçu",
      in_progress: "En cours",
      resolved: "Résolu",
    };
    return items
      .map(
        (f, i) =>
          `### ${i + 1}. [${kindLabels[f.kind]}] ${f.title}\n` +
          `- **Statut** : ${statusLabels[f.status]}\n` +
          `- **Écran** : ${f.page_context || "Non précisé"}\n` +
          `- **Auteur** : ${f.user_email || "Utilisateur"}\n` +
          `- **Date** : ${f.created_at ? f.created_at.slice(0, 16).replace("T", " ") : "—"}\n` +
          `- **Détail** : ${f.description || "(sans description)"}` +
          (f.admin_reply ? `\n- **Réponse admin** : ${f.admin_reply}` : "")
      )
      .join("\n\n");
  };

  const handleCopyFeedback = async (items: UserFeedbackItem[]) => {
    if (items.length === 0) return;
    try {
      await navigator.clipboard.writeText(formatFeedbackForAi(items));
      flashSaved(
        items.length === 1
          ? "Retour copié (prêt à coller dans le chat)"
          : `${items.length} retours copiés en Markdown`
      );
    } catch {
      flashSaved("Impossible d'accéder au presse-papiers");
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateFeedback || !fbTitle.trim()) return;
    setSendingFb(true);
    try {
      const sent = await onCreateFeedback({
        kind: fbKind,
        title: fbTitle.trim(),
        description: fbDesc.trim(),
        page_context: fbContext.trim() || currentScreenLabel,
        user_email: data.user?.email ?? "",
      });
      if (!sent) return;
      setFbTitle("");
      setFbDesc("");
      flashSaved("Retour enregistré et notification ajoutée !");
    } finally {
      setSendingFb(false);
    }
  };

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const [emailPassword, setEmailPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [askDeletePassword, setAskDeletePassword] = useState(false);
  const emailChanged = email.trim().toLowerCase() !== (data.user?.email ?? "").toLowerCase();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await onUpdateProfile({
      display_name: displayName.trim(),
      email: email.trim(),
      current_password: emailPassword || undefined,
    });
    if (!saved) return;
    setEmailPassword("");
    flashSaved("Profil mis à jour");
  };

  const [profileAccError, setProfileAccError] = useState<string | null>(null);

  const handleAddAccountFromProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileAccError(null);
    const bal = parseAmount(newAccBalance);
    if (!newAccName.trim()) return;
    if (!Number.isFinite(bal)) {
      return reportInvalidAmount(e.currentTarget as HTMLFormElement, newAccBalance);
    }

    const ibanCheck = validateIbanInput(newAccIban);
    if (!ibanCheck.valid) {
      setProfileAccError(ibanCheck.error);
      return;
    }
    const last4Check = validateCardLast4Input(newAccLast4);
    if (!last4Check.valid) {
      setProfileAccError(last4Check.error);
      return;
    }

    const cleanIban = newAccIban.replace(/\s+/g, "").toUpperCase();
    const cleanLast4 = newAccLast4.replace(/\D/g, "").slice(-4);
    if (editingAccId) {
      const saved = await onUpdateAccount({
        id: editingAccId,
        name: newAccName.trim(),
        role: newAccRole,
        institution: newAccBank.trim(),
        balance: bal,
        color: newAccColor,
        card_network: newAccNetwork,
        card_tier: newAccTier,
        iban: cleanIban,
        card_last4: cleanLast4,
      });
      if (!saved) return;
      setEditingAccId(null);
      flashSaved("Compte, carte et IBAN mis à jour");
    } else {
      const saved = await onCreateAccount({
        name: newAccName.trim(),
        role: newAccRole,
        institution: newAccBank.trim(),
        balance: bal,
        color: newAccColor,
        card_network: newAccNetwork,
        card_tier: newAccTier,
        iban: cleanIban,
        card_last4: cleanLast4,
      });
      if (!saved) return;
      flashSaved("Compte ajouté à ton profil");
    }
    setNewAccName("");
    setNewAccBank("");
    setNewAccBalance("0");
    setNewAccIban("");
    setNewAccLast4("");
  };

  const handleSaveApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await onUpdateSettings({
      savings_target_mode: savingsMode,
      savings_target_amount: savingsAmount,
      savings_target_percent: savingsPercent,
      living_floor_amount: livingFloor,
    });
    if (saved) flashSaved("Stratégie d'épargne enregistrée");
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMsg(null);
    if (authPending2fa) {
      const res = await onAuthAction({
        action: "verify_2fa",
        challengeToken: authPending2fa.challengeToken,
        code: auth2faCode.trim(),
      });
      if (res.error) {
        setAuthError(res.error);
      } else {
        setAuthPending2fa(null);
        setAuth2faCode("");
        setAuthMsg("Connexion vérifiée !");
      }
      return;
    }
    const res = await onAuthAction({
      action: authMode,
      email: authEmail,
      display_name: authName || "Utilisateur",
      password: authPassword,
    });
    if (res.error) {
      setAuthError(res.error);
    } else if (res.requires2fa && res.challengeToken) {
      setAuthPending2fa({ challengeToken: res.challengeToken, email: res.email || authEmail });
      setAuth2faCode("");
      setAuthPassword("");
    } else {
      setAuthMsg(authMode === "register" ? "Compte créé et connecté !" : "Connexion réussie !");
      setAuthPassword("");
    }
  };

  const shareUrl =
    typeof window !== "undefined" && window.location.hostname === "localhost"
      ? `${window.location.origin}/bienvenue`
      : "https://ankora.be/bienvenue";
  const shareMessage =
    "Je te partage Ankora, l'application francophone que j'utilise pour connaître mon vrai disponible et lisser mes factures annuelles :";
  const encodedShareTextWithUrl = encodeURIComponent(`${shareMessage} ${shareUrl}`);
  const encodedShareUrl = encodeURIComponent(shareUrl);
  const encodedShareText = encodeURIComponent(shareMessage);
  const whatsappShareHref = `https://wa.me/?text=${encodedShareTextWithUrl}`;
  const telegramShareHref = `https://t.me/share/url?url=${encodedShareUrl}&text=${encodedShareText}`;
  const smsShareHref = `sms:?&body=${encodedShareTextWithUrl}`;
  const mailShareHref = `mailto:?subject=${encodeURIComponent("Découvre Ankora — Budget, Lissage & Impôts")}&body=${encodeURIComponent(`${shareMessage}\n\n${shareUrl}\n\nTu pourras y créer ton propre espace 100 % privé et vierge.`)}`;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      flashSaved("Lien d'invitation Ankora copié !");
      window.setTimeout(() => setShareCopied(false), 2400);
    } catch {
      flashSaved("Partage ce lien : https://ankora.be/bienvenue");
    }
  };

  const handleNativeShare = async () => {
    const sharePayload = {
      title: "Ankora — Budget, Lissage & Impôts",
      text: "Je te partage Ankora, l'application que j'utilise pour piloter mon budget, lisser mes factures annuelles et préparer Tax-on-web :",
      url: shareUrl,
    };
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share(sharePayload);
        return;
      } catch (err) {
        // Si l'utilisateur ferme la feuille de partage iOS, ne pas afficher d'erreur
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    await handleCopyShareLink();
  };

  const modules = data.user?.enabled_modules ?? {
    taxes: true,
    commitments: true,
    lissage: true,
    csvImport: true,
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Profil & Réglages"
      subtitle="Compte, banques, objectif d'épargne et sécurité"
    >
      <div className="space-y-4">
        {/* Carte identité Apple ID Liquid Glass avec photo de profil recadrable (JPEG/PNG/WebP/HEIC) */}
        <div className="apple-hero flex items-center gap-3.5 p-4">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              aria-label="Choisir ou modifier ta photo de profil"
              title="Modifier ta photo de profil (JPEG, PNG, WebP, HEIC iPhone)"
              className="group relative rounded-full transition active:scale-95"
            >
              <UserAvatar
                name={data.user?.display_name}
                avatarUrl={data.user?.avatar_url}
                size="lg"
              />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-[#0c1a20] text-[#fae392] shadow-md transition group-hover:scale-105">
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*,.heic,.heif"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                e.currentTarget.value = "";
                if (f) setCropFile(f);
              }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-bold tracking-tight">
              {data.user?.display_name ?? "Profil local"}
            </p>
            <p className="truncate text-[13px] text-[var(--text-secondary)]">
              {data.user?.email ?? "Non connecté"}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="tap-area text-[11px] font-semibold text-[var(--brand-strong)] hover:underline"
              >
                {data.user?.avatar_url ? "Changer la photo" : "Ajouter une photo"}
              </button>
              {data.user?.avatar_url && (
                <>
                  <span className="text-[10px] text-[var(--text-muted)]" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const saved = await onUpdateProfile({ avatar_url: null });
                      if (saved) flashSaved("Photo de profil retirée");
                    }}
                    className="text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--red)]"
                  >
                    Retirer
                  </button>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await onAuthAction({ action: "logout" });
            }}
            title="Se déconnecter de cet espace"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--red)] transition hover:brightness-110 active:scale-95"
          >
            <LogOut className="h-3.5 w-3.5" />
            Déconnexion
          </button>
        </div>

        <AvatarCropModal
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={async (dataUrl) => {
            const saved = await onUpdateProfile({ avatar_url: dataUrl });
            if (!saved) return;
            setCropFile(null);
            flashSaved("Photo de profil enregistrée !");
          }}
        />

        {/* Navigation interne haute lisibilité (5 onglets, anti-débordement 375 px) */}
        <div className="apple-segmented grid grid-cols-5 text-[10px] font-semibold sm:text-[11.5px]">
          {(
            [
              { id: "profile", label: "Profil" },
              { id: "accounts", label: "Comptes" },
              { id: "app", label: "Épargne" },
              { id: "security", label: "Sécurité" },
              { id: "feedback", label: "Retours" },
            ] as const
          ).map((t) => {
            const openFbCount = (data.feedbackItems ?? []).filter((f) => f.status !== "resolved").length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`relative truncate rounded-[12px] px-1 py-2 max-[359px]:px-0 max-[359px]:text-[10.5px] transition ${
                  subTab === t.id
                    ? "apple-segmented-active"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.label}
                {t.id === "feedback" && openFbCount > 0 && (
                  <span className="ml-0.5 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[var(--brand)] px-1 text-[9px] font-bold text-white">
                    {openFbCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {savedNotice && (
          <div className="animate-sheet flex items-center gap-2 rounded-[14px] border border-[var(--green)]/30 bg-[var(--green-soft)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--green)]">
            <CheckCircle2 className="h-4 w-4" /> {savedNotice}
          </div>
        )}

        {subTab === "profile" && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="apple-card space-y-3 p-4">
              <div className="space-y-1">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Prénom ou nom affiché
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Adresse e-mail
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px]"
                />
              </div>
              {emailChanged && (
                <PasswordConfirmField
                  id="ankora-email-password"
                  value={emailPassword}
                  onChange={setEmailPassword}
                />
              )}
            </div>

            {/* Formule actuelle transparente */}
            <div className="apple-card flex flex-wrap items-center justify-between gap-2 border-[var(--brand)]/25 px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Formule actuelle : Accès gratuit (lancement)
                </p>
                <p className="text-[11.5px] text-[var(--text-secondary)]">
                  Toutes les fonctions budgétaires incluses · 0 pub · 0 revente de données
                </p>
              </div>
              <span className="rounded-full border border-[var(--green)]/35 bg-[var(--green-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--green)]">
                0{"\u00A0"}€ / mois
              </span>
            </div>

            {/* Apparence + Modules personnalisables */}
            <div className="apple-card flex items-center justify-between px-4 py-3.5">
              <div>
                <p className="text-[14px] font-semibold">Apparence de l&apos;interface</p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  {data.settings.theme === "dark" ? "Thème sombre Apple Glass" : "Thème clair Apple"}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    theme: data.settings.theme === "dark" ? "light" : "dark",
                  })
                }
                className="flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-2 text-[12px] font-semibold text-[var(--text-primary)]"
              >
                {data.settings.theme === "dark" ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-[var(--gold)]" /> Mode clair
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-[var(--brand-strong)]" /> Mode sombre
                  </>
                )}
              </button>
            </div>

            <div className="apple-card p-4">
              <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold">
                <Sliders className="h-4 w-4 text-[var(--brand-strong)]" />
                Fonctionnalités actives
              </div>
              <div className="space-y-3 text-[13px]">
                {(
                  [
                    { key: "lissage", label: "Lissage des factures annuelles" },
                    { key: "commitments", label: "Engagements modulables (SPF)" },
                    { key: "taxes", label: "Espace Impôts (Tax-on-web)" },
                    { key: "csvImport", label: "Import de relevés CSV / PDF" },
                  ] as const
                ).map((m) => (
                  <div key={m.key} className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">{m.label}</span>
                    <AppleSwitch
                      checked={modules[m.key]}
                      label={m.label}
                      onChange={async (next) => {
                        await onUpdateProfile({
                          enabled_modules: { ...modules, [m.key]: next },
                        });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="apple-btn-primary w-full rounded-[15px] py-3 text-[14px] font-semibold"
            >
              Enregistrer le profil
            </button>

            {/* Partager Ankora avec un proche (page découverte publique, 0 donnée partagée) */}
            <div className="apple-card space-y-3 p-4">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                  <Share2 className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[14px] font-semibold">Partager Ankora avec un ami</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-secondary)]">
                    Ton proche arrive sur la page de découverte pour créer son propre espace
                    vierge et privé. Aucune de tes données n&apos;est jamais partagée.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3 py-2 text-[12.5px] font-semibold text-[var(--brand-strong)] transition-[transform,opacity] active:scale-[0.98]"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Partager
                </button>
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] transition-[transform,border-color] hover:border-[var(--brand)] active:scale-[0.98]"
                >
                  {shareCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--green)]" aria-hidden="true" />
                      Lien copié
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[var(--brand-strong)]" aria-hidden="true" />
                      Copier le lien
                    </>
                  )}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                <a
                  href={whatsappShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--text-primary)] transition-[border-color] hover:border-[var(--green)]"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-[var(--green)]" aria-hidden="true" />
                  WhatsApp
                </a>
                <a
                  href={telegramShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--text-primary)] transition-[border-color] hover:border-[var(--blue)]"
                >
                  <Send className="h-3.5 w-3.5 text-[var(--blue)]" aria-hidden="true" />
                  Telegram
                </a>
                <a
                  href={smsShareHref}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--text-primary)] transition-[border-color] hover:border-[var(--brand)]"
                >
                  <Smartphone className="h-3.5 w-3.5 text-[var(--brand-strong)]" aria-hidden="true" />
                  SMS
                </a>
                <a
                  href={mailShareHref}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--text-primary)] transition-[border-color] hover:border-[var(--gold)]"
                >
                  <Mail className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
                  E-mail
                </a>
              </div>
              <p className="truncate rounded-[10px] bg-[var(--bg-control)] px-3 py-1.5 text-center font-mono text-[11.5px] text-[var(--text-muted)]">
                https://ankora.be/bienvenue
              </p>
            </div>

            {/* Clause de vérification & signalement d'anomalie */}
            <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">
                Données indicatives &amp; droit à la vérification
              </p>
              <p className="mt-1">
                Ankora fait son maximum pour afficher des calculs fiables à partir des données que
                tu saisis, mais aucun outil informatique n&apos;est à l&apos;abri d&apos;une
                erreur. Ces chiffres restent purement indicatifs (aucun conseil financier ni fiscal)
                : vérifie toujours tes soldes bancaires et documents officiels.
              </p>
              <button
                type="button"
                onClick={() => setSubTab("feedback")}
                className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[var(--brand-strong)] hover:underline"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Signaler un bug, une incohérence ou une idée →
              </button>
            </div>
          </form>
        )}

        {subTab === "accounts" && (
          <div className="space-y-4">
            <div className="apple-card p-4">
              <div className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold">
                <Wallet className="h-4 w-4 text-[var(--brand-strong)]" />
                Mes comptes configurés ({data.accounts.length})
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {data.accounts.map((acc) => (
                  <div key={acc.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BankLogo
                        institution={acc.institution}
                        name={acc.name}
                        role={acc.role}
                        color={acc.color}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold">{acc.name}</p>
                        <p className="truncate text-[11px] text-[var(--text-secondary)]">
                          {ROLE_LABELS[acc.role]}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-bold tabular-nums">
                        {formatEur(acc.balance)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAccId(acc.id);
                          setNewAccName(acc.name);
                          setNewAccRole(acc.role);
                          setNewAccBank(acc.institution);
                          setNewAccBalance(String(acc.balance));
                          setNewAccColor(acc.color);
                          setNewAccNetwork(acc.card_network ?? (acc.role === "savings" ? "savings" : "bancontact"));
                          setNewAccTier(acc.card_tier ?? "classic");
                          setNewAccIban(formatIbanLive(acc.iban ?? ""));
                          setNewAccLast4(acc.card_last4 ?? "");
                        }}
                        aria-label="Modifier ce compte et son solde"
                        className="tap-area rounded-full bg-[var(--bg-control)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <ConfirmDeleteButton
                        label="Supprimer ce compte"
                        onConfirm={() => onDeleteAccount(acc.id)}
                        className="tap-area rounded-full bg-[var(--bg-control)] p-1.5 text-[var(--text-muted)] hover:text-[var(--red)]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleAddAccountFromProfile} className="apple-card space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold">
                  {editingAccId ? `Modifier « ${newAccName || "ce compte"} »` : "Ajouter un compte bancaire"}
                </p>
                {editingAccId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAccId(null);
                      setNewAccName("");
                      setNewAccBank("");
                      setNewAccBalance("0");
                      setNewAccIban("");
                      setNewAccLast4("");
                    }}
                    className="text-[11px] font-semibold text-[var(--text-secondary)] underline"
                  >
                    Annuler l&apos;édition
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                placeholder="Ex. Belfius Joint, Compte Projets..."
                value={newAccName}
                onChange={(e) => setNewAccName(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
              <AppleSelect
                value={newAccRole}
                onChange={(v) => setNewAccRole(v as AccountRole)}
                options={[
                  { value: "main", label: "Compte principal", hint: "Rentrées & factures" },
                  { value: "savings", label: "Compte épargne", hint: "Provisions lissées & épargne" },
                  { value: "daily", label: "Vie courante (compte quotidien)", hint: "Reste à vivre" },
                  { value: "cash", label: "Portefeuille espèces", hint: "Argent liquide & retraits DAB" },
                  { value: "other", label: "Autre compte", hint: "Réserve ou projets" },
                ]}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Banque (ex. Belfius)"
                  value={newAccBank}
                  onChange={(e) => setNewAccBank(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px]"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Solde (€)"
                  value={newAccBalance}
                  onChange={(e) => setNewAccBalance(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px] tabular-nums"
                />
              </div>
              <AppleSelect
                value={newAccNetwork}
                onChange={(v) => setNewAccNetwork(v as CardNetwork)}
                options={CARD_NETWORK_OPTIONS}
              />
              <div className="grid grid-cols-5 gap-1.5">
                {CARD_TIER_OPTIONS.map((tier) => (
                  <button
                    key={tier.value}
                    type="button"
                    onClick={() => setNewAccTier(tier.value)}
                    className={`flex flex-col items-center gap-1 rounded-[10px] border p-1.5 text-center transition ${
                      newAccTier === tier.value
                        ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-control)]"
                    }`}
                  >
                    <span
                      className="h-4 w-full rounded-[5px] border border-white/20"
                      style={{
                        background:
                          tier.value === "classic"
                            ? `linear-gradient(135deg, ${newAccColor}, #0f172a)`
                            : tier.swatch,
                      }}
                    />
                    <span className="text-[9px] font-semibold leading-tight">{tier.label}</span>
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="IBAN (BE68 5390 ...)"
                    value={newAccIban}
                    onChange={(e) => {
                      setNewAccIban(formatIbanLive(e.target.value));
                      setProfileAccError(null);
                    }}
                    className="apple-input col-span-2 px-3.5 py-2.5 font-mono text-[13px] tracking-wide uppercase"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="4 chiff."
                    value={newAccLast4}
                    onChange={(e) => {
                      setNewAccLast4(e.target.value.replace(/\D/g, "").slice(0, 4));
                      setProfileAccError(null);
                    }}
                    className="apple-input px-3 py-2.5 text-center font-mono text-[13px] tracking-widest"
                  />
                </div>
                {profileAccError && (
                  <p
                    role="alert"
                    className="rounded-[10px] border border-[var(--red)]/35 bg-[var(--red-soft)] px-3 py-2 text-[11.5px] font-medium text-[var(--red)]"
                  >
                    {profileAccError}
                  </p>
                )}
              </div>
              <BankColorPicker
                color={newAccColor}
                onChangeColor={setNewAccColor}
                detectedBank={detectBankPreset(`${newAccBank} ${newAccName}`)}
                onSelectBankPreset={(bank) => {
                  if (!newAccBank.trim()) setNewAccBank(bank.name);
                }}
              />
              <button
                type="submit"
                className="apple-btn-primary flex w-full items-center justify-center gap-1.5 rounded-[13px] py-2.5 text-[14px] font-semibold"
              >
                {editingAccId ? (
                  "Enregistrer les modifications"
                ) : (
                  <>
                    <Plus className="h-4 w-4 stroke-[2.5]" /> Ajouter ce compte
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {subTab === "app" && (
          <form onSubmit={handleSaveApp} className="space-y-4">
            {/* Simulateur interactif d'objectif d'épargne libre */}
            <div className="apple-card space-y-3.5 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--green-soft)] text-[var(--green)]">
                    <PiggyBank className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[14px] font-semibold">Stratégie d&apos;épargne libre</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Hors provisions lissées (taxes & factures annuelles)
                    </p>
                  </div>
                </div>
              </div>

              <div className="apple-segmented grid grid-cols-3 text-[11px] font-semibold sm:text-[12px]">
                <button
                  type="button"
                  onClick={() => setSavingsMode("smart")}
                  className={`flex items-center justify-center gap-1 rounded-[11px] py-1.5 transition ${
                    savingsMode === "smart" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Sparkles className="h-3 w-3" /> Intelligent
                </button>
                <button
                  type="button"
                  onClick={() => setSavingsMode("fixed")}
                  className={`rounded-[11px] py-1.5 transition ${
                    savingsMode === "fixed" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                  }`}
                >
                  Fixe (€)
                </button>
                <button
                  type="button"
                  onClick={() => setSavingsMode("percent")}
                  className={`rounded-[11px] py-1.5 transition ${
                    savingsMode === "percent" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                  }`}
                >
                  % rentrées
                </button>
              </div>

              {/* Raccourcis adaptés au mode choisi (zéro doublon € vs %) */}
              {savingsMode === "smart" ? (
                <div className="space-y-2.5">
                  <div className="rounded-[14px] border border-[var(--brand)]/25 bg-[var(--brand-soft)]/50 p-3 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--brand-strong)]">
                        Montant conseillé ce mois-ci
                      </span>
                      <strong className="text-[16px] tabular-nums text-[var(--green)]">
                        {formatEur(savingsPreview.effective)}
                      </strong>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                      Règle de base : 20 % du disponible après charges (
                      {formatEur(summary.availableAfterCommitted)}, soit{" "}
                      {formatEur(savingsPreview.rawSmart20)}), en protégeant toujours ton plancher
                      de vie courante.
                    </p>
                    {savingsPreview.cappedByFloor && (
                      <p className="mt-1.5 rounded-[10px] border border-[var(--gold)]/35 bg-[var(--gold-soft)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--gold)]">
                        Plafonné à {formatEur(savingsPreview.effective)} ce mois-ci pour préserver
                        ton plancher de {formatEur(livingFloor)} (au lieu de{" "}
                        {formatEur(savingsPreview.rawSmartUncapped)}).
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[12px] tabular-nums">
                      <span className="text-[var(--text-secondary)]">
                        Plancher reste à vivre protégé
                      </span>
                      <strong className="text-[14px] text-[var(--text-primary)]">
                        {formatEur(livingFloor)}
                      </strong>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[11.5px] font-semibold">
                      {[450, 600, 750].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setLivingFloor(val)}
                          className={`rounded-[11px] border py-1.5 tabular-nums transition active:scale-95 ${
                            livingFloor === val
                              ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)]"
                          }`}
                        >
                          Min. {val} €
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min={250}
                      max={1500}
                      step={25}
                      value={livingFloor}
                      onChange={(e) => setLivingFloor(Number(e.target.value))}
                      className="w-full accent-teal-500"
                    />
                  </div>
                </div>
              ) : savingsMode === "fixed" ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-1.5 text-[12px] font-semibold">
                    {[150, 250, 400].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSavingsAmount(val)}
                        className={`rounded-[11px] border py-2 tabular-nums transition active:scale-95 ${
                          savingsAmount === val
                            ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)]"
                        }`}
                      >
                        {val} € / mois
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[13px] tabular-nums">
                    <span className="text-[var(--text-secondary)]">Montant libre par mois</span>
                    <strong className="text-[16px] text-[var(--green)]">
                      {formatEur(savingsAmount)}
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(500, Math.round(savingsPreview.maxSafe))}
                    step={10}
                    value={savingsAmount}
                    onChange={(e) => setSavingsAmount(Number(e.target.value))}
                    className="w-full accent-teal-500"
                  />
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
                    {[
                      { label: "5 % · Prudent", pct: 5 },
                      { label: "10 % · Équilibré", pct: 10 },
                      { label: "15 % · Ambitieux", pct: 15 },
                    ].map((preset) => (
                      <button
                        key={preset.pct}
                        type="button"
                        onClick={() => setSavingsPercent(preset.pct)}
                        className={`rounded-[11px] border py-2 transition active:scale-95 ${
                          savingsPercent === preset.pct
                            ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[13px] tabular-nums">
                    <span className="text-[var(--text-secondary)]">Pourcentage des rentrées</span>
                    <strong className="text-[16px] text-[var(--green)]">{savingsPercent} %</strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={1}
                    value={savingsPercent}
                    onChange={(e) => setSavingsPercent(Number(e.target.value))}
                    className="w-full accent-teal-500"
                  />
                </div>
              )}

              {/* Impact en direct sur l'année (aligné avec la projection 12 mois) */}
              <div className="grid grid-cols-2 gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3 text-[12px] tabular-nums">
                <div>
                  <p className="text-[var(--text-secondary)]">Épargne sur 12 mois</p>
                  <p className="mt-0.5 text-[15px] font-bold text-[var(--green)]">
                    +{formatEur(savingsPreview.annualProjection)}
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    Calculée mois par mois ({savingsPreview.rate} % ce mois)
                  </p>
                </div>
                <div className="border-l border-[var(--border-subtle)] pl-3">
                  <p className="text-[var(--text-secondary)]">
                    Reste à vivre ({data.accounts.find((a) => a.role === "daily")?.name ?? "Compte quotidien"})
                  </p>
                  <p className="mt-0.5 text-[15px] font-bold text-[var(--blue)]">
                    {formatEur(savingsPreview.livingLeft)}
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {savingsPreview.exceedsBudget
                      ? "Plafonné à ton disponible"
                      : savingsPreview.livingLeft <= 0
                        ? "Plus rien pour vivre"
                        : savingsMode === "smart" && savingsPreview.livingLeft < livingFloor
                        ? "Sous ton plancher"
                        : savingsPreview.cappedByFloor
                        ? "Plancher protégé"
                        : "Équilibre sain"}
                  </p>
                </div>
              </div>
            </div>

            {/* Statut synchronisation UE */}
            <div className="apple-card p-4">
              <div className="flex items-start gap-2.5 rounded-[14px] bg-[var(--bg-control)] p-3 text-[12px] text-[var(--text-secondary)]">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    Stockage :{" "}
                    {data.storageMode === "postgres"
                      ? "Synchronisé · Serveurs en Europe"
                      : "Session temporaire"}
                  </p>
                    <p className="mt-0.5">
                      Tes comptes, factures et opérations sont sauvegardés automatiquement dans ton
                      espace privé en Union européenne.
                    </p>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="apple-btn-primary w-full rounded-[15px] py-3 text-[14px] font-semibold"
            >
              Enregistrer mes préférences
            </button>
          </form>
        )}

        {subTab === "security" && (
          <div className="space-y-4">
            <div className="apple-card space-y-3 p-4">
              <PasskeySetupCard
                user={data.user}
                onBootstrapUpdated={(next) => onBootstrapUpdated?.(next)}
                onNotify={flashSaved}
              />

              <TwoFactorSetupCard
                user={data.user}
                onBootstrapUpdated={(next) => onBootstrapUpdated?.(next)}
                onNotify={flashSaved}
              />
            </div>

            {data.user ? (
              <div className="apple-card flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--green)]" />
                    <span>Session sécurisée active</span>
                  </div>
                  <p className="mt-1 truncate text-[12px] text-[var(--text-secondary)]">
                    Connecté en tant que <strong className="text-[var(--text-primary)]">{data.user.email}</strong>
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-[var(--green)]/30 bg-[var(--green-soft)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--green)]">
                  Protégée
                </span>
              </div>
            ) : (
            <form onSubmit={handleAuthSubmit} className="apple-card space-y-3 p-4">
              {authPending2fa ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[13px] font-semibold">
                    <ShieldCheck className="h-4 w-4 text-[var(--green)]" aria-hidden="true" />
                    Vérification en 2 étapes ({authPending2fa.email})
                  </div>
                  <label htmlFor="ankora-profile-2fa-code" className="block text-[12px] text-[var(--text-secondary)]">
                    Saisis le code à 6 chiffres de ton application d&apos;authentification ou un code de secours :
                  </label>
                  <input
                    id="ankora-profile-2fa-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="000 000"
                    value={auth2faCode}
                    onChange={(e) => setAuth2faCode(e.target.value.slice(0, 16))}
                    required
                    className="apple-input w-full px-3.5 py-2.5 text-center font-mono text-[18px] font-bold tracking-[0.25em] tabular-nums"
                  />
                  {authError && (
                    <p role="alert" className="text-[12px] text-[var(--red)]">
                      {authError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthPending2fa(null);
                        setAuth2faCode("");
                        setAuthError(null);
                      }}
                      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)]"
                    >
                      Retour
                    </button>
                    <button
                      type="submit"
                      className="apple-btn-primary flex flex-1 items-center justify-center gap-1.5 rounded-[13px] py-2.5 text-[14px] font-semibold"
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      Vérifier le code
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="apple-segmented grid grid-cols-2 text-[12px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setAuthMode("register")}
                      className={`flex items-center justify-center gap-1 rounded-[11px] py-1.5 ${
                        authMode === "register" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                      }`}
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Créer un compte
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMode("login")}
                      className={`flex items-center justify-center gap-1 rounded-[11px] py-1.5 ${
                        authMode === "login" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                      }`}
                    >
                      <LogIn className="h-3.5 w-3.5" /> Se connecter
                    </button>
                  </div>

                  {authMode === "register" && (
                    <input
                      type="text"
                      placeholder="Ton prénom"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      required
                      className="apple-input w-full px-3.5 py-2.5 text-[16px] sm:text-[14px]"
                    />
                  )}
                  <input
                    type="email"
                    placeholder="Adresse e-mail"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    required
                    className="apple-input w-full px-3.5 py-2.5 text-[16px] sm:text-[14px]"
                  />
                  <input
                    type="password"
                    placeholder="Mot de passe (8 caractères min.)"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    required
                    minLength={authMode === "register" ? 8 : 1}
                    className="apple-input w-full px-3.5 py-2.5 text-[16px] sm:text-[14px]"
                  />

                  {authError && (
                    <p role="alert" className="text-[12px] text-[var(--red)]">
                      {authError}
                    </p>
                  )}
                  {authMsg && <p className="text-[12px] text-[var(--green)]">{authMsg}</p>}

                  <button
                    type="submit"
                    className="apple-btn-primary flex w-full items-center justify-center gap-1.5 rounded-[13px] py-2.5 text-[14px] font-semibold"
                  >
                    <KeyRound className="h-4 w-4" />
                    {authMode === "register" ? "Créer mon compte sécurisé" : "Me connecter"}
                  </button>
                </>
              )}
            </form>
            )}

            <div className="apple-card space-y-2.5 p-4">
              <p className="text-[13px] font-semibold">Conformité RGPD & Aide</p>
              {onOpenGuide && (
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="flex w-full items-center justify-between rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-[0.99]"
                >
                  <span className="flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-[var(--brand-strong)]" />
                    Guide interactif (Passkey, 2FA, lissage…)
                  </span>
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                </button>
              )}
              <button
                type="button"
                onClick={handleExportRgpdJson}
                className="flex w-full items-center justify-between rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-[0.99]"
              >
                <span className="flex items-center gap-2">
                  <Download className="h-4 w-4 text-[var(--brand-strong)]" />
                  Exporter toutes mes données (JSON · RGPD)
                </span>
                <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
              </button>
              <Link
                href="/confidentialite"
                onClick={onClose}
                className="flex w-full items-center justify-between rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                <span className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[var(--brand-strong)]" />
                  Confidentialité, Sécurité & RGPD
                </span>
                <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
              </Link>
              <Link
                href="/cookies"
                onClick={onClose}
                className="flex w-full items-center justify-between rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                <span className="flex items-center gap-2">
                  <Cookie className="h-4 w-4 text-[var(--brand-strong)]" />
                  Politique de cookies (Zéro traceur)
                </span>
                <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
              </Link>
              <Link
                href="/bienvenue"
                onClick={onClose}
                className="flex w-full items-center justify-between rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                <span className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-[var(--brand-strong)]" />
                  Aperçu de la page publique
                </span>
                <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
              </Link>
            </div>

            <button
              type="button"
              onClick={async () => {
                await onAuthAction({ action: "logout" });
                flashSaved("Session fermée");
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-[14px] border border-[var(--red)]/25 bg-[var(--red-soft)] py-3 text-[13px] font-semibold text-[var(--red)]"
            >
              <LogOut className="h-4 w-4" /> Fermer la session active
            </button>

            {/* Droit à l'effacement RGPD (Article 17) : suppression définitive du compte et de toutes les données */}
            <div className="rounded-[18px] border border-[var(--red)]/30 bg-[var(--red-soft)]/45 p-4">
              <p className="text-[13px] font-bold text-[var(--red)]">
                Zone de danger · Effacement RGPD
              </p>
              <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                Supprime définitivement ton compte, tes comptes bancaires, factures, opérations,
                passkeys et sessions. Pense à exporter ton JSON avant.
              </p>

              {!showDeleteAccount ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteAccount(true);
                    setDeleteConfirmText("");
                    setDeleteAccountError(null);
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--red)]/40 bg-[var(--bg-card)] px-3.5 py-2 text-[12px] font-semibold text-[var(--red)] transition hover:bg-[var(--red)] hover:text-white active:scale-95"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Supprimer définitivement mon compte et mes données
                </button>
              ) : (
                <div className="mt-3 space-y-2.5 rounded-[14px] border border-[var(--red)]/35 bg-[var(--bg-card)] p-3">
                  <label
                    htmlFor="ankora-delete-account-confirm"
                    className="block text-[11.5px] font-semibold text-[var(--text-primary)]"
                  >
                    Tape <span className="font-mono text-[var(--red)]">SUPPRIMER</span> pour
                    confirmer l&apos;effacement irréversible :
                  </label>
                  <input
                    id="ankora-delete-account-confirm"
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="SUPPRIMER"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    className="apple-input w-full px-3 py-2 font-mono text-[13px] font-semibold uppercase"
                  />
                  {askDeletePassword && (
                    <PasswordConfirmField
                      id="ankora-delete-password"
                      value={deletePassword}
                      onChange={setDeletePassword}
                    />
                  )}
                  {deleteAccountError && (
                    <p role="alert" className="text-[11.5px] font-medium text-[var(--red)]">
                      {deleteAccountError}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        deletingAccount || deleteConfirmText.trim().toUpperCase() !== "SUPPRIMER"
                      }
                      onClick={async () => {
                        setDeletingAccount(true);
                        setDeleteAccountError(null);
                        try {
                          const res = await fetch("/api/auth", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "delete_account",
                              confirm_text: deleteConfirmText.trim(),
                              current_password: deletePassword || undefined,
                            }),
                          });
                          const json = await res.json().catch(() => ({}));
                          if (!res.ok) {
                            if (json.code === "reauth_required") setAskDeletePassword(true);
                            setDeleteAccountError(
                              json.error || "Impossible de supprimer le compte pour le moment."
                            );
                            return;
                          }
                          await clearAnkoraLocalStorage();
                          window.location.href = "/bienvenue";
                        } catch {
                          setDeleteAccountError("Erreur réseau. Vérifie ta connexion.");
                        } finally {
                          setDeletingAccount(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--red)] px-4 py-2 text-[12px] font-semibold text-white transition active:scale-95 disabled:opacity-45"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deletingAccount ? "Suppression..." : "Confirmer la suppression définitive"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteAccount(false);
                        setDeleteConfirmText("");
                        setDeleteAccountError(null);
                      }}
                      className="rounded-full border border-[var(--border-subtle)] px-3.5 py-2 text-[12px] font-semibold text-[var(--text-secondary)]"
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === "feedback" && (
          <div className="space-y-4">
            <form onSubmit={handleSubmitFeedback} className="apple-card space-y-3.5 p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                  <MessageSquarePlus className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[14px] font-semibold">Signaler un bug ou proposer une idée</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Transmis directement à l&apos;équipe Ankora avec suivi dans la cloche
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    { id: "bug", label: "Bug" },
                    { id: "suggestion", label: "Idée" },
                    { id: "coherence", label: "Cohérence" },
                    { id: "question", label: "Question" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFbKind(item.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-[11px] border py-2 text-[11.5px] font-semibold transition active:scale-95 ${
                      fbKind === item.id
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <FeedbackKindIcon kind={item.id} className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] font-semibold text-[var(--text-secondary)]">
                  Écran concerné
                </label>
                <input
                  type="text"
                  value={fbContext}
                  onChange={(e) => setFbContext(e.target.value)}
                  placeholder="Ex. Accueil, Factures, Comptes..."
                  className="apple-input w-full px-3.5 py-2 text-[13px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] font-semibold text-[var(--text-secondary)]">
                  Résumé court
                </label>
                <input
                  type="text"
                  required
                  value={fbTitle}
                  onChange={(e) => setFbTitle(e.target.value)}
                  placeholder="Ex. Ajouter un filtre par magasin, bouton décalé sur iPhone..."
                  className="apple-input w-full px-3.5 py-2.5 text-[13.5px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] font-semibold text-[var(--text-secondary)]">
                  Détails (étapes pour reproduire ou idée complète)
                </label>
                <textarea
                  rows={3}
                  value={fbDesc}
                  onChange={(e) => setFbDesc(e.target.value)}
                  placeholder="Décris ce que tu as vu ou ce que tu aimerais améliorer..."
                  className="apple-input w-full resize-none px-3.5 py-2.5 text-[13px]"
                />
              </div>

              <button
                type="submit"
                disabled={sendingFb || !fbTitle.trim()}
                className="apple-btn-primary flex w-full items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[13.5px] font-semibold disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {sendingFb ? "Envoi en cours..." : "Envoyer le retour"}
              </button>
            </form>

            {/* Liste des retours : vue Admin (tous les utilisateurs + Copier IA + Répondre) vs Utilisateur (ses propres demandes uniquement) */}
            <div className="apple-card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                    {data.user?.is_admin
                      ? `Boîte retours Admin (${(data.feedbackItems ?? []).length})`
                      : `Mes retours envoyés (${(data.feedbackItems ?? []).length})`}
                    {data.user?.is_admin && (
                      <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--brand-strong)]">
                        Admin uniquement
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {data.user?.is_admin
                      ? "Visible uniquement par ton compte administrateur · copie 1 clic pour l'IA"
                      : "Tes messages restent privés entre toi et l'administrateur Ankora"}
                  </p>
                </div>
                {data.user?.is_admin && (data.feedbackItems ?? []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleCopyFeedback(data.feedbackItems ?? [])}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--brand-strong)] transition active:scale-95"
                  >
                    <Copy className="h-3.5 w-3.5" /> Tout copier (IA)
                  </button>
                )}
              </div>

              {(data.feedbackItems ?? []).length === 0 ? (
                <p className="rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/50 px-3 py-5 text-center text-[12px] text-[var(--text-muted)]">
                  Aucun retour enregistré pour l&apos;instant. Les bugs et idées envoyés apparaîtront ici et dans la cloche de notifications.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(data.feedbackItems ?? []).map((fb) => {
                    const statusLabel =
                      fb.status === "resolved"
                        ? "Résolu"
                        : fb.status === "in_progress"
                          ? "En cours"
                          : "Reçu";
                    const statusClass =
                      fb.status === "resolved"
                        ? "bg-[var(--green-soft)] text-[var(--green)]"
                        : fb.status === "in_progress"
                          ? "bg-[var(--gold-soft)] text-[var(--gold)]"
                          : "bg-[var(--brand-soft)] text-[var(--brand-strong)]";

                    return (
                      <div
                        key={fb.id}
                        className="rounded-[15px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[var(--brand-strong)]">
                                <FeedbackKindIcon kind={fb.kind} className="h-3.5 w-3.5" />
                              </span>
                              <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                                {fb.title}
                              </p>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusClass}`}
                              >
                                {statusLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                              {fb.page_context || "Général"}
                              {fb.user_email ? ` · ${fb.user_email}` : ""}
                              {fb.created_at ? ` · ${fb.created_at.slice(0, 10)}` : ""}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {data.user?.is_admin && (
                              <button
                                type="button"
                                onClick={() => handleCopyFeedback([fb])}
                                title="Copier ce retour pour l'IA"
                                className="rounded-full bg-[var(--bg-card)] p-1.5 text-[var(--brand-strong)] transition hover:scale-105"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {onDeleteFeedback && (
                              <ConfirmDeleteButton
                                label="Supprimer ce retour"
                                onConfirm={() => onDeleteFeedback(fb.id)}
                                className="rounded-full bg-[var(--bg-card)] p-1.5 text-[var(--text-muted)] hover:text-[var(--red)]"
                              />
                            )}
                          </div>
                        </div>

                        {fb.description && (
                          <p className="mt-2 whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--text-secondary)]">
                            {fb.description}
                          </p>
                        )}

                        {fb.admin_reply && (
                          <div className="mt-2 rounded-[11px] border border-[var(--brand)]/25 bg-[var(--brand-soft)]/40 px-3 py-2 text-[11.5px]">
                            <p className="font-semibold text-[var(--brand-strong)]">Réponse :</p>
                            <p className="mt-0.5 text-[var(--text-primary)]">{fb.admin_reply}</p>
                          </div>
                        )}

                        {data.user?.is_admin && onUpdateFeedback && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2 text-[10.5px] font-semibold">
                            {(["open", "in_progress", "resolved"] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => onUpdateFeedback({ id: fb.id, status: st })}
                                className={`rounded-full border px-2.5 py-0.5 transition ${
                                  fb.status === st
                                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                                    : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)]"
                                }`}
                              >
                                {st === "open" ? "Reçu" : st === "in_progress" ? "En cours" : "Résolu"}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingReplyId(editingReplyId === fb.id ? null : fb.id);
                                setReplyDraftById((prev) => ({
                                  ...prev,
                                  [fb.id]: prev[fb.id] ?? fb.admin_reply ?? "",
                                }));
                              }}
                              className="ml-auto text-[11px] font-semibold text-[var(--brand-strong)] hover:underline"
                            >
                              {editingReplyId === fb.id ? "Fermer" : "Répondre"}
                            </button>
                          </div>
                        )}

                        {data.user?.is_admin && editingReplyId === fb.id && onUpdateFeedback && (
                          <div className="mt-2 flex gap-1.5">
                            <input
                              type="text"
                              value={replyDraftById[fb.id] ?? ""}
                              onChange={(e) =>
                                setReplyDraftById((prev) => ({ ...prev, [fb.id]: e.target.value }))
                              }
                              placeholder="Ta réponse à l'utilisateur..."
                              className="apple-input flex-1 px-3 py-1.5 text-[12px]"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const saved = await onUpdateFeedback({
                                  id: fb.id,
                                  admin_reply: replyDraftById[fb.id] ?? "",
                                });
                                if (!saved) return;
                                setEditingReplyId(null);
                                flashSaved("Réponse enregistrée");
                              }}
                              className="apple-btn-primary rounded-[10px] px-3 py-1.5 text-[11.5px] font-semibold"
                            >
                              OK
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
