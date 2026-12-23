"use client";

import { PasswordConfirmField } from "@/components/PasswordConfirmField";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import type { BootstrapPayload, UserProfile } from "@/lib/types";

interface TwoFactorSetupCardProps {
  user: UserProfile | null;
  onBootstrapUpdated: (next: BootstrapPayload) => void;
  onNotify: (msg: string) => void;
}

interface SetupPayload {
  qrDataUrl: string;
  manualKey: string;
  secret: string;
  otpauthUri: string;
  issuer: string;
  account: string;
}

function formatShortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("fr-BE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function TwoFactorSetupCard({
  user,
  onBootstrapUpdated,
  onNotify,
}: TwoFactorSetupCardProps) {
  const mfaEnabled = Boolean(user?.mfa_enabled);
  const backupCount = user?.mfa_backup_codes_count ?? 0;
  const verifiedLabel = formatShortDate(user?.mfa_verified_at);

  const [mode, setMode] = useState<"idle" | "setup" | "backup_display" | "disable" | "regen">("idle");
  const [setupData, setSetupData] = useState<SetupPayload | null>(null);
  const [code, setCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askPassword, setAskPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedBackups, setCopiedBackups] = useState(false);

  const codeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode === "setup" || mode === "disable" || mode === "regen") {
      const id = window.setTimeout(() => codeInputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [mode]);

  const startSetup = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setup", current_password: password || undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.code === "reauth_required") setAskPassword(true);
        setError(json.error || "Impossible de démarrer la configuration 2FA.");
        return;
      }
      setAskPassword(false);
      setPassword("");
      setSetupData(json as SetupPayload);
      setCode("");
      setMode("setup");
    } catch {
      setError("Erreur réseau. Vérifie ta connexion.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm", code: code.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Code invalide.");
        return;
      }
      if (json.bootstrap) {
        onBootstrapUpdated(json.bootstrap as BootstrapPayload);
      }
      setBackupCodes(Array.isArray(json.backupCodes) ? (json.backupCodes as string[]) : []);
      setSetupData(null);
      setCode("");
      setMode("backup_display");
      onNotify("Double authentification (2FA) activée !");
    } catch {
      setError("Erreur réseau. Vérifie ta connexion.");
    } finally {
      setLoading(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disable", code: code.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Impossible de désactiver la 2FA.");
        return;
      }
      if (json.bootstrap) {
        onBootstrapUpdated(json.bootstrap as BootstrapPayload);
      }
      setCode("");
      setMode("idle");
      onNotify("Double authentification désactivée");
    } catch {
      setError("Erreur réseau. Vérifie ta connexion.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerateBackups = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate_backup_codes", code: code.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Code à 6 chiffres incorrect.");
        return;
      }
      if (json.bootstrap) {
        onBootstrapUpdated(json.bootstrap as BootstrapPayload);
      }
      setBackupCodes(Array.isArray(json.backupCodes) ? (json.backupCodes as string[]) : []);
      setCode("");
      setMode("backup_display");
      onNotify("8 nouveaux codes de secours générés");
    } catch {
      setError("Erreur réseau. Vérifie ta connexion.");
    } finally {
      setLoading(false);
    }
  };

  const copyManualKey = async () => {
    if (!setupData) return;
    try {
      await navigator.clipboard.writeText(setupData.secret);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2400);
    } catch {
      setError("Sélectionnez et copiez la clé manuellement.");
    }
  };

  const copyAllBackupCodes = async () => {
    if (backupCodes.length === 0) return;
    const content = `Ankora — Codes de secours 2FA (${user?.email ?? ""})\nChaque code est à usage unique :\n\n${backupCodes.join("\n")}`;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedBackups(true);
      window.setTimeout(() => setCopiedBackups(false), 2400);
    } catch {
      setError("Copiez les codes manuellement avant de fermer.");
    }
  };

  return (
    <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
      {/* En-tête statut 2FA */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] ${
              mfaEnabled
                ? "bg-[var(--green-soft)] text-[var(--green)]"
                : "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
            }`}
          >
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="flex flex-wrap items-center gap-1.5 text-[14px] font-semibold">
              Double authentification (2FA)
              {mfaEnabled ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--green-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--green)]">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Actif
                </span>
              ) : (
                <span className="rounded-full bg-[var(--bg-control)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
                  Inactif
                </span>
              )}
            </p>
            <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-secondary)]">
              {mfaEnabled
                ? `Protégé par code à 6 chiffres${verifiedLabel ? ` · activée le ${verifiedLabel}` : ""}`
                : "Code temporaire à 6 chiffres (Dashlane, Apple Mots de passe, Authenticator)"}
            </p>
            {mfaEnabled && mode === "idle" && (
              <p className="mt-1 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                {backupCount} code{backupCount > 1 ? "s" : ""} de secours disponible
                {backupCount > 1 ? "s" : ""}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Actions principales en mode repos */}
      {mode === "idle" && (
        <div className="flex flex-wrap gap-2">
          {askPassword && !mfaEnabled && (
            <PasswordConfirmField id="ankora-2fa-password" value={password} onChange={setPassword} />
          )}
          {!mfaEnabled ? (
            <button
              type="button"
              disabled={loading}
              onClick={startSetup}
              className="apple-btn-primary inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[13px] px-4 py-2 text-[13px] font-semibold transition-[transform,opacity] active:scale-[0.98] disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {loading ? "Préparation du QR code..." : "Activer la double authentification"}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setCode("");
                  setMode("regen");
                }}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2 text-[12px] font-semibold text-[var(--text-primary)] transition-[transform,border-color] hover:border-[var(--brand)] active:scale-[0.98]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[var(--brand-strong)]" aria-hidden="true" />
                Codes de secours
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setCode("");
                  setMode("disable");
                }}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red-soft)] px-3.5 py-2 text-[12px] font-semibold text-[var(--red)] transition-[transform,opacity] hover:brightness-110 active:scale-[0.98]"
              >
                <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                Désactiver
              </button>
            </>
          )}
        </div>
      )}

      {/* Assistant d'activation : QR code + Clé manuelle + Validation 6 chiffres */}
      {mode === "setup" && setupData && (
        <div className="space-y-3.5 rounded-[18px] border border-[var(--border-strong)] bg-[var(--bg-control)]/70 p-3.5">
          <div className="space-y-1">
            <p className="text-[12.5px] font-bold text-[var(--text-primary)]">
              1. Scannez ce QR code ou copiez la clé manuelle
            </p>
            <p className="text-[11.5px] leading-snug text-[var(--text-secondary)]">
              Ouvrez Dashlane, Apple Mots de passe, Google Authenticator ou Authy pour ajouter
              Ankora.
            </p>
          </div>

          {/* QR code généré 100 % localement */}
          <div className="flex justify-center">
            <div className="rounded-[14px] bg-white p-2.5 shadow-sm ring-1 ring-black/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={setupData.qrDataUrl}
                alt="QR code de configuration double authentification Ankora"
                width={176}
                height={176}
                className="h-44 w-44 rounded-[6px]"
              />
            </div>
          </div>

          {/* Alternative clé manuelle toujours visible (pratique sur le même téléphone) */}
          <div className="space-y-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-secondary)]">
                <KeyRound className="h-3.5 w-3.5 text-[var(--brand-strong)]" aria-hidden="true" />
                Impossible de scanner ? Clé manuelle
              </span>
              <button
                type="button"
                onClick={copyManualKey}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-[9px] border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--brand-strong)] transition-[transform,background-color] active:scale-95"
              >
                {copiedKey ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> Copié
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copier la clé
                  </>
                )}
              </button>
            </div>

            <code className="block select-all break-all rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2 text-center font-mono text-[13px] font-bold tracking-[0.12em] tabular-nums text-[var(--text-primary)]">
              {setupData.manualKey}
            </code>

            <p className="text-[11px] leading-snug text-[var(--text-muted)]">
              Dans <strong>Dashlane</strong> : ouvrez la fiche <strong>Ankora</strong> →{" "}
              <em>Modifier</em> → section <strong>Double authentification (2FA)</strong> → supprime
              l&apos;ancienne clé si présente → <em>Ajouter / Saisir la clé manuellement</em> → collez
              la clé ci-dessus.
            </p>

            <span className="sr-only" aria-live="polite">
              {copiedKey ? "Clé de configuration copiée dans le presse-papiers." : ""}
            </span>
          </div>

          {/* Étape 2 : confirmation par code à 6 chiffres */}
          <form onSubmit={handleConfirmSetup} className="space-y-2.5 pt-1">
            <div className="space-y-1">
              <label
                htmlFor="ankora-2fa-setup-code"
                className="block text-[12px] font-bold text-[var(--text-primary)]"
              >
                2. Saisis le code à 6 chiffres affiché
              </label>
              <input
                ref={codeInputRef}
                id="ankora-2fa-setup-code"
                name="totp_setup_code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                required
                aria-required="true"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "ankora-2fa-error" : undefined}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, "").slice(0, 7))}
                placeholder="000 000"
                className="apple-input w-full px-3.5 py-2.5 text-center font-mono text-[20px] font-bold tracking-[0.3em] tabular-nums"
              />
            </div>

            {error && (
              <p
                id="ankora-2fa-error"
                role="alert"
                className="rounded-[11px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-2 text-[12px] font-medium text-[var(--red)]"
              >
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode("idle");
                  setSetupData(null);
                  setError(null);
                }}
                className="min-h-[42px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text-secondary)]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={loading || code.replace(/\D/g, "").length < 6}
                className="apple-btn-primary min-h-[42px] flex-1 rounded-[12px] px-4 py-2 text-[13px] font-semibold disabled:opacity-50"
              >
                {loading ? "Vérification..." : "Confirmer et activer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Affichage unique des 8 codes de secours */}
      {mode === "backup_display" && backupCodes.length > 0 && (
        <div className="space-y-3 rounded-[18px] border border-[var(--green)]/35 bg-[var(--green-soft)]/35 p-3.5">
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-[13px] font-bold text-[var(--text-primary)]">
                Sauvegarde tes 8 codes de secours
              </p>
              <p className="text-[11.5px] leading-snug text-[var(--text-secondary)]">
                Conserve-les dans Dashlane ou en lieu sûr. Ils ne seront plus réaffichés et te
                permettront de te connecter si tu changes de téléphone.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {backupCodes.map((bc) => (
              <code
                key={bc}
                className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-center font-mono text-[13px] font-bold tracking-[0.08em] tabular-nums text-[var(--text-primary)]"
              >
                {bc}
              </code>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={copyAllBackupCodes}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-[var(--brand)]/35 bg-[var(--bg-surface)] px-3 py-2 text-[12.5px] font-semibold text-[var(--brand-strong)]"
            >
              {copiedBackups ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> Codes copiés
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copier les 8 codes
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setBackupCodes([]);
                setMode("idle");
              }}
              className="apple-btn-primary min-h-[40px] rounded-[12px] px-4 py-2 text-[12.5px] font-semibold"
            >
              C&apos;est noté
            </button>
          </div>
          <span className="sr-only" aria-live="polite">
            {copiedBackups ? "Les 8 codes de secours ont été copiés." : ""}
          </span>
        </div>
      )}

      {/* Confirmation désactivation ou régénération des codes de secours */}
      {(mode === "disable" || mode === "regen") && (
        <form
          onSubmit={mode === "disable" ? handleDisable : handleRegenerateBackups}
          className="space-y-2.5 rounded-[16px] border border-[var(--border-strong)] bg-[var(--bg-control)]/70 p-3.5"
        >
          <div className="space-y-1">
            <label
              htmlFor="ankora-2fa-manage-code"
              className="block text-[12.5px] font-bold text-[var(--text-primary)]"
            >
              {mode === "disable"
                ? "Confirme la désactivation de la 2FA"
                : "Générer 8 nouveaux codes de secours"}
            </label>
            <p className="text-[11.5px] text-[var(--text-secondary)]">
              {mode === "disable"
                ? "Saisis le code à 6 chiffres de ton application (ou un code de secours) :"
                : "Les anciens codes de secours seront remplacés. Saisis ton code à 6 chiffres :"}
            </p>
            <input
              ref={codeInputRef}
              id="ankora-2fa-manage-code"
              type="text"
              inputMode={mode === "disable" ? "text" : "numeric"}
              autoComplete="one-time-code"
              required
              aria-required="true"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "ankora-2fa-manage-error" : undefined}
              value={code}
              onChange={(e) => setCode(e.target.value.slice(0, 16))}
              placeholder={mode === "disable" ? "000000 ou XXXX-XXXX" : "000 000"}
              className="apple-input mt-1 w-full px-3.5 py-2.5 text-center font-mono text-[18px] font-bold tracking-[0.2em] tabular-nums"
            />
          </div>

          {error && (
            <p
              id="ankora-2fa-manage-error"
              role="alert"
              className="rounded-[11px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-2 text-[12px] font-medium text-[var(--red)]"
            >
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setMode("idle");
                setCode("");
                setError(null);
              }}
              className="min-h-[40px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text-secondary)]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading || code.trim().length < 6}
              className={`min-h-[40px] flex-1 rounded-[12px] px-4 py-2 text-[12.5px] font-semibold disabled:opacity-50 ${
                mode === "disable"
                  ? "border border-[var(--red)]/35 bg-[var(--red-soft)] text-[var(--red)]"
                  : "apple-btn-primary"
              }`}
            >
              {loading
                ? "Validation..."
                : mode === "disable"
                  ? "Désactiver la 2FA"
                  : "Remplacer mes codes"}
            </button>
          </div>
        </form>
      )}

      {/* Erreur globale en mode idle */}
      {mode === "idle" && error && (
        <p
          role="alert"
          className="rounded-[11px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-2 text-[12px] font-medium text-[var(--red)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
