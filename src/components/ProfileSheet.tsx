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
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import type { BootstrapPayload, ThemeMode } from "@/lib/types";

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
}

export function ProfileSheet({
  open,
  onClose,
  data,
  onUpdateSettings,
  onUpdateProfile,
  onAuthAction,
}: ProfileSheetProps) {
  const [subTab, setSubTab] = useState<"profile" | "security" | "app">("profile");

  // Profil
  const [displayName, setDisplayName] = useState(data.user?.display_name ?? "Thierry");
  const [email, setEmail] = useState(data.user?.email ?? "thierry@ankora.be");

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
      subtitle="Compte, sécurité moderne et personnalisation"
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

        {/* Navigation interne Apple */}
        <div className="grid grid-cols-3 rounded-[14px] bg-[var(--bg-control)] p-1 text-[12px] font-semibold">
          <button
            type="button"
            onClick={() => setSubTab("profile")}
            className={`rounded-[10px] py-2 transition ${
              subTab === "profile"
                ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Mon profil
          </button>
          <button
            type="button"
            onClick={() => setSubTab("app")}
            className={`rounded-[10px] py-2 transition ${
              subTab === "app"
                ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Application
          </button>
          <button
            type="button"
            onClick={() => setSubTab("security")}
            className={`rounded-[10px] py-2 transition ${
              subTab === "security"
                ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Sécurité
          </button>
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

            {/* Modules personnalisables */}
            <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
              <div className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold">
                <Sliders className="h-4 w-4 text-[var(--brand-strong)]" />
                Modules actifs sur mon espace
              </div>
              <div className="space-y-2.5 text-[13px]">
                {(
                  [
                    { key: "lissage", label: "Lissage des factures annuelles & provisions" },
                    { key: "commitments", label: "Engagements modulables (SPF Finances)" },
                    { key: "taxes", label: "Espace Impôts Belgique (Tax-on-web)" },
                    { key: "csvImport", label: "Import de relevés bancaires CSV" },
                  ] as const
                ).map((m) => (
                  <label key={m.key} className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">{m.label}</span>
                    <input
                      type="checkbox"
                      checked={modules[m.key]}
                      onChange={async (e) => {
                        await onUpdateProfile({
                          enabled_modules: { ...modules, [m.key]: e.target.checked },
                        });
                      }}
                      className="h-4 w-4 accent-teal-500"
                    />
                  </label>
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

            {/* Thème sombre / clair */}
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

            {/* Objectif d'épargne mensuel */}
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

            {/* Statut base PostgreSQL / Supabase */}
            <div className="flex items-start gap-2.5 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-[12px] text-[var(--text-secondary)]">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  Stockage : {data.storageMode === "postgres" ? "PostgreSQL Docker actif" : "Mode mémoire temporaire"}
                </p>
                <p className="mt-0.5">
                  Schéma 100 % compatible Supabase : remplacez <code>DATABASE_URL</code> dans{" "}
                  <code>.env.local</code> lors du déploiement.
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
            {/* Options modernes : Passkey + MFA */}
            <div className="space-y-2.5 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Fingerprint className="h-5 w-5 text-[var(--brand-strong)]" />
                  <div>
                    <p className="text-[14px] font-semibold">Clé d&apos;accès (Passkey)</p>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      Face ID, Touch ID ou Windows Hello (prêt pour Supabase Auth)
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(data.user?.passkey_enabled)}
                  onChange={(e) => onUpdateProfile({ passkey_enabled: e.target.checked })}
                  className="h-4 w-4 accent-teal-500"
                />
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-2.5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-5 w-5 text-[var(--green)]" />
                  <div>
                    <p className="text-[14px] font-semibold">Double authentification (2FA)</p>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      Code à usage unique via application d&apos;authentification
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(data.user?.mfa_enabled)}
                  onChange={(e) => onUpdateProfile({ mfa_enabled: e.target.checked })}
                  className="h-4 w-4 accent-teal-500"
                />
              </div>
            </div>

            {/* Création de compte / Connexion */}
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
