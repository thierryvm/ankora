"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie, ShieldCheck, X } from "lucide-react";

const STORAGE_KEY = "ankora_cookie_notice_v1";

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) setVisible(true);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const acknowledge = (choice: "essential_only" | "acknowledged") => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ choice, savedAt: new Date().toISOString() })
      );
    } catch {
      // Ignore
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Information cookies et RGPD"
      className="fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-lg animate-sheet sm:bottom-5"
    >
      <div className="apple-card border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 p-4 shadow-2xl backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
              <Cookie className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Zéro cookie publicitaire · RGPD Belgique / UE
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                Ankora utilise uniquement un cookie technique{" "}
                <strong className="text-[var(--text-primary)]">strictement nécessaire</strong> à
                votre session sécurisée (<code className="text-[11px]">HttpOnly</code>). Aucun
                traceur publicitaire ni revente de données.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => acknowledge("essential_only")}
            aria-label="Fermer la bannière"
            className="rounded-full p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {showDetails && (
          <div className="mt-3 space-y-2 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3 text-[11.5px] text-[var(--text-secondary)]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">
                Cookie de session (ankora_session)
              </span>
              <span className="rounded-full bg-[var(--green-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--green)]">
                Toujours actif
              </span>
            </div>
            <p>
              Indispensable pour garder votre compte connecté de manière chiffrée. Exempté de
              consentement préalable selon la directive ePrivacy.
            </p>
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
              <span className="font-semibold text-[var(--text-primary)]">
                Publicité, analytique tiers & profilage
              </span>
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                Aucun (0)
              </span>
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-[11.5px]">
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              className="font-semibold text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
            >
              {showDetails ? "Masquer les détails" : "Détails"}
            </button>
            <Link
              href="/cookies"
              className="font-semibold text-[var(--brand-strong)] hover:underline"
            >
              Politique cookies
            </Link>
            <Link
              href="/confidentialite"
              className="font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              RGPD
            </Link>
          </div>

          <button
            type="button"
            onClick={() => acknowledge("acknowledged")}
            className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12px] font-semibold"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Compris
          </button>
        </div>
      </div>
    </div>
  );
}
