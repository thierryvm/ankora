"use client";

import { PasswordConfirmField } from "@/components/PasswordConfirmField";
import { useEffect, useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import {
  CheckCircle2,
  Fingerprint,
  Plus,
  Smartphone,
  Trash2,
} from "lucide-react";
import type { BootstrapPayload, UserProfile } from "@/lib/types";

interface PasskeyItem {
  id: string;
  device_name: string;
  backed_up: boolean;
  created_at: string;
  last_used_at: string | null;
}

interface PasskeySetupCardProps {
  user: UserProfile | null;
  onBootstrapUpdated: (next: BootstrapPayload) => void;
  onNotify: (msg: string) => void;
}

function detectDefaultDeviceName(): string {
  if (typeof navigator === "undefined") return "Mon appareil";
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return "Mon iPhone (Face ID)";
  if (/iPad/i.test(ua)) return "Mon iPad";
  if (/Android/i.test(ua)) return "Mon téléphone Android";
  if (/Macintosh|Mac OS/i.test(ua)) return "Mon Mac (Touch ID)";
  if (/Windows/i.test(ua)) return "Mon PC Windows";
  return "Mon appareil";
}

function formatDateShort(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("fr-BE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function PasskeySetupCard({
  user,
  onBootstrapUpdated,
  onNotify,
}: PasskeySetupCardProps) {
  const [supported, setSupported] = useState(true);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deviceName, setDeviceName] = useState("");
  const [showNameForm, setShowNameForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askPassword, setAskPassword] = useState(false);
  const [password, setPassword] = useState("");

  useEffect(() => {
    setSupported(typeof window !== "undefined" && typeof window.PublicKeyCredential !== "undefined");
    setDeviceName(detectDefaultDeviceName());
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    setLoadingList(true);
    fetch("/api/auth/passkey")
      .then((r) => (r.ok ? r.json() : { passkeys: [] }))
      .then((json) => {
        if (active && Array.isArray(json.passkeys)) {
          setPasskeys(json.passkeys as PasskeyItem[]);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const activeCount = Math.max(passkeys.length, user?.passkey_count ?? 0);
  const isActive = activeCount > 0;

  const handleRegister = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!supported) {
      setError("Ton navigateur actuel ne prend pas en charge les clés d'accès (Passkey).");
      return;
    }
    setAdding(true);
    try {
      const optRes = await fetch("/api/auth/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register_options",
          current_password: password || undefined,
        }),
      });
      const optJson = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optJson.options) {
        if (optJson.code === "reauth_required") setAskPassword(true);
        setError(optJson.error || "Impossible d'initialiser la clé d'accès.");
        return;
      }
      setAskPassword(false);
      setPassword("");

      const attestation = await startRegistration({ optionsJSON: optJson.options });

      const verifyRes = await fetch("/api/auth/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register_verify",
          response: attestation,
          device_name: deviceName.trim() || detectDefaultDeviceName(),
        }),
      });
      const verifyJson = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        setError(verifyJson.error || "Impossible d'enregistrer cette clé d'accès.");
        return;
      }
      if (Array.isArray(verifyJson.passkeys)) {
        setPasskeys(verifyJson.passkeys as PasskeyItem[]);
      }
      if (verifyJson.bootstrap) {
        onBootstrapUpdated(verifyJson.bootstrap as BootstrapPayload);
      }
      setShowNameForm(false);
      onNotify("Clé d'accès (Passkey) enregistrée !");
    } catch (err) {
      if (err instanceof Error && err.name === "NotAllowedError") {
        setError("Ajout annulé. Clique à nouveau lorsque tu es prêt.");
      } else if (err instanceof Error && err.name === "InvalidStateError") {
        setError("Cet appareil possède déjà une clé d'accès enregistrée pour Ankora.");
      } else {
        setError("Échec de l'enregistrement de la clé d'accès. Vérifie Face ID / Touch ID / Dashlane.");
      }
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (credentialId: string) => {
    setError(null);
    setDeletingId(credentialId);
    try {
      const res = await fetch("/api/auth/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", credentialId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Impossible de supprimer cette clé.");
        return;
      }
      if (Array.isArray(json.passkeys)) {
        setPasskeys(json.passkeys as PasskeyItem[]);
      }
      if (json.bootstrap) {
        onBootstrapUpdated(json.bootstrap as BootstrapPayload);
      }
      onNotify("Clé d'accès supprimée");
    } catch {
      setError("Erreur réseau lors de la suppression.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] ${
              isActive
                ? "bg-[var(--green-soft)] text-[var(--green)]"
                : "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
            }`}
          >
            <Fingerprint className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="flex flex-wrap items-center gap-1.5 text-[14px] font-semibold">
              Clé d&apos;accès (Passkey)
              {isActive ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--green-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--green)]">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Actif · {activeCount}
                </span>
              ) : (
                <span className="rounded-full bg-[var(--bg-control)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
                  Inactif
                </span>
              )}
            </p>
            <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-secondary)]">
              Connexion biométrique en 1 geste (Face ID, Touch ID, Windows Hello ou Dashlane)
            </p>
          </div>
        </div>
      </div>

      {/* Liste des clés d'accès enregistrées */}
      {!loadingList && passkeys.length > 0 && (
        <div className="space-y-1.5">
          {passkeys.map((pk) => {
            const added = formatDateShort(pk.created_at);
            const used = formatDateShort(pk.last_used_at);
            return (
              <div
                key={pk.id}
                className="flex items-center justify-between gap-2 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Smartphone
                    className="h-4 w-4 shrink-0 text-[var(--brand-strong)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
                      {pk.device_name}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {added ? `Ajoutée le ${added}` : "Clé active"}
                      {used ? ` · utilisée le ${used}` : ""}
                      {pk.backed_up ? " · synchronisée" : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingId === pk.id}
                  onClick={() => handleDelete(pk.id)}
                  aria-label={`Supprimer la clé d'accès ${pk.device_name}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-muted)] transition-[color,transform] hover:text-[var(--red)] active:scale-95 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Formulaire d'ajout rapide */}
      {showNameForm ? (
        <form
          onSubmit={handleRegister}
          className="space-y-2.5 rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-control)]/70 p-3"
        >
          <div className="space-y-1">
            <label
              htmlFor="ankora-passkey-device-name"
              className="block text-[12px] font-semibold text-[var(--text-secondary)]"
            >
              Nom de cet appareil ou coffre-fort
            </label>
            <input
              id="ankora-passkey-device-name"
              type="text"
              maxLength={60}
              required
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="Ex. iPhone de Thierry, Dashlane, PC…"
              className="apple-input w-full px-3 py-2 text-[16px] sm:text-[13.5px]"
            />
          </div>
          {askPassword && (
            <PasswordConfirmField
              id="ankora-passkey-password"
              value={password}
              onChange={setPassword}
            />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setShowNameForm(false);
                setError(null);
              }}
              className="min-h-[40px] rounded-[11px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text-secondary)]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={adding}
              className="apple-btn-primary inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[11px] px-3.5 py-2 text-[12.5px] font-semibold disabled:opacity-50"
            >
              <Fingerprint className="h-4 w-4" aria-hidden="true" />
              {adding ? "Confirmation biométrique..." : "Enregistrer la clé"}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          disabled={!supported || adding}
          onClick={() => {
            setError(null);
            setShowNameForm(true);
          }}
          className={`inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[13px] px-4 py-2 text-[13px] font-semibold transition-[transform,border-color,opacity] active:scale-[0.98] disabled:opacity-50 ${
            isActive
              ? "border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] hover:border-[var(--brand)]"
              : "apple-btn-primary"
          }`}
        >
          {isActive ? (
            <>
              <Plus className="h-4 w-4 text-[var(--brand-strong)]" aria-hidden="true" />
              Ajouter un autre appareil
            </>
          ) : (
            <>
              <Fingerprint className="h-4 w-4" aria-hidden="true" />
              Activer la clé d&apos;accès (Passkey)
            </>
          )}
        </button>
      )}

      {error && (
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
