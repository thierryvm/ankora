"use client";

import { useState } from "react";
import {
  ShieldCheck,
  Fingerprint,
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
  Trash2,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { AppleSelect } from "./AppleSelect";
import { BankColorPicker, detectBankPreset } from "./BankColorPicker";
import { formatEur } from "@/lib/budget";
import type { AccountRole, BootstrapPayload, ThemeMode } from "@/lib/types";

interface ProfileSheetProps {
  open: boolean;
  onClose: () => void;
  data: BootstrapPayload;
  onUpdateSettings: (patch: {
    app_name?: string;
    theme?: ThemeMode;
    savings_target_mode?: "fixed" | "percent";
    savings_target_amount?: number;
    savings_target_percent?: number;
  }) => Promise<void>;
  onUpdateProfile: (patch: {
    display_name?: string;
    email?: string;
    passkey_enabled?: boolean;
    mfa_enabled?: boolean;
    enabled_modules?: {
      taxes: boolean;
      commitments: boolean;
      lissage: boolean;
      csvImport: boolean;
    };
  }) => Promise<void>;
  onAuthAction: (payload: {
    action: "register" | "login" | "logout";
    email?: string;
    display_name?: string;
    password?: string;
  }) => Promise<{ error?: string }>;
  onCreateAccount: (payload: {
    name: string;
    role: AccountRole;
    institution: string;
    balance: number;
    color: string;
  }) => Promise<void>;
  onDeleteAccount: (id: string) => Promise<void>;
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
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 ${
        checked ? "bg-[var(--brand)]" : "bg-[var(--bg-control)]"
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
  daily: "Vie courante (Revolut)",
  other: "Compte secondaire",
};

export function ProfileSheet({
  open,
  onClose,
  data,
  onUpdateSettings,
  onUpdateProfile,
  onAuthAction,
  onCreateAccount,
  onDeleteAccount,
}: ProfileSheetProps) {
  const [subTab, setSubTab] = useState<"profile" | "accounts" | "app" | "security">("profile");

  // Profil
  const [displayName, setDisplayName] = useState(data.user?.display_name ?? "Thierry");
  const [email, setEmail] = useState(data.user?.email ?? "thierry@ankora.be");

  // Ajout rapide de compte depuis le profil
  const [newAccName, setNewAccName] = useState("");
  const [newAccRole, setNewAccRole] = useState<AccountRole>("other");
  const [newAccBank, setNewAccBank] = useState("");
  const [newAccBalance, setNewAccBalance] = useState("0");
  const [newAccColor, setNewAccColor] = useState("#C8102E");

  // App settings
  const [appName, setAppName] = useState(data.settings.app_name);
  const [savingsMode, setSavingsMode] = useState<"fixed" | "percent">(
    data.settings.savings_target_mode
  );
  const [savingsAmount, setSavingsAmount] = useState(String(data.settings.savings_target_amount));
  const [savingsPercent, setSavingsPercent] = useState(String(data.settings.savings_target_percent));

  // Auth form
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [authEmail, setAuthEmail] = useState("");
  const [authName, setAuthName] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const initials = (data.user?.display_name ?? "AN")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({ display_name: displayName.trim(), email: email.trim() });
    flashSaved("Profil mis à jour");
  };

  const handleAddAccountFromProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const bal = Number(newAccBalance.replace(",", ".")) || 0;
    if (!newAccName.trim()) return;
    await onCreateAccount({
      name: newAccName.trim(),
      role: newAccRole,
      institution: newAccBank.trim(),
      balance: bal,
      color: newAccColor,
    });
    setNewAccName("");
    setNewAccBank("");
    setNewAccBalance("0");
    flashSaved("Compte ajouté à votre profil");
  };

  const handleSaveApp = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({
      app_name: appName.trim() || "Ankora",
      savings_target_mode: savingsMode,
      savings_target_amount: Number(savingsAmount.replace(",", ".")) || 0,
      savings_target_percent: Number(savingsPercent.replace(",", ".")) || 10,
    });
    flashSaved("Préférences enregistrées");
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMsg(null);
    const res = await onAuthAction({
      action: authMode,
      email: authEmail,
      display_name: authName || "Utilisateur",
      password: authPassword,
    });
    if (res.error) {
      setAuthError(res.error);
    } else {
      setAuthMsg(authMode === "register" ? "Compte créé et connecté !" : "Connexion réussie !");
      setAuthPassword("");
    }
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
      subtitle="Identité, comptes bancaires, sécurité et préférences"
    >
      <div className="space-y-4">
        {/* Carte identité Apple ID style */}
        <div className="flex items-center gap-3.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-teal-700 text-[16px] font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold">
              {data.user?.display_name ?? "Profil local"}
            </p>
            <p className="truncate text-[13px] text-[var(--text-secondary)]">
              {data.user?.email ?? "Non connecté"}
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              data.storageMode === "postgres"
                ? "bg-[var(--green-soft)] text-[var(--green)]"
                : "bg-[var(--gold-soft)] text-[var(--gold)]"
            }`}
          >
            {data.storageMode === "postgres" ? "PostgreSQL" : "Mémoire"}
          </span>
        </div>

        {/* Navigation interne Apple (4 onglets) */}
        <div className="grid grid-cols-4 rounded-[14px] bg-[var(--bg-control)] p-1 text-[11px] font-semibold sm:text-[12px]">
          {(
            [
              { id: "profile", label: "Profil" },
              { id: "accounts", label: "Comptes" },
              { id: "app", label: "Appli" },
              { id: "security", label: "Sécurité" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`rounded-[10px] py-2 transition ${
                subTab === t.id
                  ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {savedNotice && (
          <div className="flex items-center gap-2 rounded-[14px] bg-[var(--green-soft)] px-3.5 py-2 text-[13px] font-medium text-[var(--green)]">
            <CheckCircle2 className="h-4 w-4" /> {savedNotice}
          </div>
        )}

        {subTab === "profile" && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Prénom ou nom affiché</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Adresse e-mail</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>

            {/* Modules personnalisables avec interrupteurs iOS */}
            <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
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
                    { key: "csvImport", label: "Import de relevés CSV" },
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
              className="w-full rounded-[14px] bg-[var(--brand)] py-3 text-[14px] font-semibold text-white"
            >
              Enregistrer le profil
            </button>
          </form>
        )}

        {subTab === "accounts" && (
          <div className="space-y-4">
            <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
              <div className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold">
                <Wallet className="h-4 w-4 text-[var(--brand-strong)]" />
                Mes comptes configurés ({data.accounts.length})
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {data.accounts.map((acc) => (
                  <div key={acc.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: acc.color }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium">{acc.name}</p>
                        <p className="truncate text-[11px] text-[var(--text-secondary)]">
                          {ROLE_LABELS[acc.role]}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold tabular-nums">
                        {formatEur(acc.balance)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteAccount(acc.id)}
                        aria-label="Supprimer ce compte"
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--red)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleAddAccountFromProfile}
              className="space-y-3 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
            >
              <p className="text-[13px] font-semibold">Ajouter un compte bancaire</p>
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
                  { value: "daily", label: "Vie courante (Revolut)", hint: "Reste à vivre" },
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
                className="flex w-full items-center justify-center gap-1.5 rounded-[12px] bg-[var(--brand)] py-2.5 text-[14px] font-semibold text-white"
              >
                <Plus className="h-4 w-4" /> Ajouter ce compte
              </button>
            </form>
          </div>
        )}

        {subTab === "app" && (
          <form onSubmit={handleSaveApp} className="space-y-4">
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">
                Nom de l&apos;application (modifiable à tout moment)
              </label>
              <input
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px] font-semibold"
              />
            </div>

            <div className="flex items-center justify-between rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3">
              <div>
                <p className="text-[14px] font-semibold">Apparence</p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  {data.settings.theme === "dark" ? "Thème sombre Apple" : "Thème clair"}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    theme: data.settings.theme === "dark" ? "light" : "dark",
                  })
                }
                className="flex items-center gap-1.5 rounded-full bg-[var(--bg-control)] px-3.5 py-2 text-[12px] font-semibold"
              >
                {data.settings.theme === "dark" ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-[var(--gold)]" /> Passer en clair
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-[var(--brand-strong)]" /> Passer en sombre
                  </>
                )}
              </button>
            </div>

            <div className="space-y-2 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <p className="text-[14px] font-semibold">Objectif d&apos;épargne libre mensuel</p>
              <div className="grid grid-cols-2 rounded-[12px] bg-[var(--bg-control)] p-1 text-[12px] font-medium">
                <button
                  type="button"
                  onClick={() => setSavingsMode("fixed")}
                  className={`rounded-[9px] py-1.5 ${
                    savingsMode === "fixed" ? "bg-[var(--bg-card)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                  }`}
                >
                  Montant fixe (€)
                </button>
                <button
                  type="button"
                  onClick={() => setSavingsMode("percent")}
                  className={`rounded-[9px] py-1.5 ${
                    savingsMode === "percent" ? "bg-[var(--bg-card)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                  }`}
                >
                  % des rentrées
                </button>
              </div>

              {savingsMode === "fixed" ? (
                <input
                  type="text"
                  inputMode="decimal"
                  value={savingsAmount}
                  onChange={(e) => setSavingsAmount(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[15px] font-semibold tabular-nums"
                />
              ) : (
                <input
                  type="text"
                  inputMode="decimal"
                  value={savingsPercent}
                  onChange={(e) => setSavingsPercent(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[15px] font-semibold tabular-nums"
                />
              )}
            </div>

            <div className="flex items-start gap-2.5 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-[12px] text-[var(--text-secondary)]">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  Stockage : {data.storageMode === "postgres" ? "PostgreSQL Docker actif" : "Mode mémoire temporaire"}
                </p>
                <p className="mt-0.5">
                  Schéma 100 % compatible Supabase : remplacez <code>DATABASE_URL</code> lors du déploiement.
                </p>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-[14px] bg-[var(--brand)] py-3 text-[14px] font-semibold text-white"
            >
              Enregistrer les préférences
            </button>
          </form>
        )}

        {subTab === "security" && (
          <div className="space-y-4">
            <div className="space-y-3 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Fingerprint className="h-5 w-5 text-[var(--brand-strong)]" />
                  <div>
                    <p className="text-[14px] font-semibold">Clé d&apos;accès (Passkey)</p>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      Face ID, Touch ID ou Windows Hello
                    </p>
                  </div>
                </div>
                <AppleSwitch
                  checked={Boolean(data.user?.passkey_enabled)}
                  label="Activer clé d'accès"
                  onChange={(next) => onUpdateProfile({ passkey_enabled: next })}
                />
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-5 w-5 text-[var(--green)]" />
                  <div>
                    <p className="text-[14px] font-semibold">Double authentification (2FA)</p>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      Code à usage unique via application 2FA
                    </p>
                  </div>
                </div>
                <AppleSwitch
                  checked={Boolean(data.user?.mfa_enabled)}
                  label="Activer double authentification"
                  onChange={(next) => onUpdateProfile({ mfa_enabled: next })}
                />
              </div>
            </div>

            <form
              onSubmit={handleAuthSubmit}
              className="space-y-3 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
            >
              <div className="grid grid-cols-2 rounded-[12px] bg-[var(--bg-control)] p-1 text-[12px] font-semibold">
                <button
                  type="button"
                  onClick={() => setAuthMode("register")}
                  className={`flex items-center justify-center gap-1 rounded-[9px] py-1.5 ${
                    authMode === "register" ? "bg-[var(--bg-card)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" /> Créer un compte
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("login")}
                  className={`flex items-center justify-center gap-1 rounded-[9px] py-1.5 ${
                    authMode === "login" ? "bg-[var(--bg-card)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" /> Se connecter
                </button>
              </div>

              {authMode === "register" && (
                <input
                  type="text"
                  placeholder="Votre prénom"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  required
                  className="apple-input w-full px-3.5 py-2.5 text-[14px]"
                />
              )}
              <input
                type="email"
                placeholder="Adresse e-mail"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                required
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
              <input
                type="password"
                placeholder="Mot de passe (8 caractères min.)"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                required
                minLength={8}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />

              {authError && <p className="text-[12px] text-[var(--red)]">{authError}</p>}
              {authMsg && <p className="text-[12px] text-[var(--green)]">{authMsg}</p>}

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1.5 rounded-[12px] bg-[var(--brand)] py-2.5 text-[14px] font-semibold text-white"
              >
                <KeyRound className="h-4 w-4" />
                {authMode === "register" ? "Créer mon compte sécurisé" : "Me connecter"}
              </button>
            </form>

            <button
              type="button"
              onClick={async () => {
                await onAuthAction({ action: "logout" });
                flashSaved("Session fermée");
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-[14px] bg-[var(--red-soft)] py-3 text-[13px] font-semibold text-[var(--red)]"
            >
              <LogOut className="h-4 w-4" /> Fermer la session active
            </button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
