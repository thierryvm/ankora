"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie, RotateCcw, ShieldCheck, X } from "lucide-react";
import { clearAnkoraLocalStorage } from "./CookieResetControls";

const STORAGE_KEY = "ankora_cookie_notice_v1";

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) setVisible(true);
    } catch {
      // Ignore storage restrictions
    }
    const handleReopen = () => {
      setShowDetails(true);
      setVisible(true);
    };
    window.addEventListener("ankora:open-cookie-banner", handleReopen);
    return () => window.removeEventListener("ankora:open-cookie-banner", handleReopen);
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
      data-cookie-notice={showDetails ? "asked" : "first-visit"}
      className="fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-lg animate-sheet sm:bottom-5"
    >
      <div className="apple-card border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 p-3 shadow-2xl sm:p-4 backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
              <Cookie className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Zéro cookie publicitaire · RGPD Europe
              </p>
              <p className="mt-1 text-[12px] leading-snug text-[var(--text-secondary)] sm:hidden">
                Un seul cookie, nécessaire à ta connexion, et une mesure de performance anonyme sans
                cookie. Aucune pub, aucune revente.
              </p>
              <p className="mt-1 hidden text-[12px] leading-relaxed text-[var(--text-secondary)] sm:block">
                Ankora utilise uniquement un cookie technique{" "}
                <strong className="text-[var(--text-primary)]">strictement nécessaire</strong> à
                ta session chiffrée, ainsi qu&apos;une mesure de performance{" "}
                <strong className="text-[var(--text-primary)]">sans cookie</strong> (anonyme).
                Aucun traceur publicitaire ni revente de données.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => acknowledge("essential_only")}
            aria-label="Fermer la bannière"
            className="tap-area rounded-full p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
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
              Indispensable pour garder ton compte connecté de manière chiffrée. Exempté de
              consentement préalable selon la directive ePrivacy.
            </p>
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
              <span className="font-semibold text-[var(--text-primary)]">
                Performance & trafic anonymes (Vercel)
              </span>
              <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-strong)]">
                Sans cookie
              </span>
            </div>
            <p>
              Mesure anonyme de vitesse et de disponibilité (Vercel Analytics &amp; Speed Insights)
              sans aucun cookie déposé ni suivi inter-sites.
            </p>
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
              <span className="font-semibold text-[var(--text-primary)]">
                Publicité & profilage tiers
              </span>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                Aucun (0)
              </span>
            </div>
            <div className="border-t border-[var(--border-subtle)] pt-2.5">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await fetch("/api/auth", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "logout" }),
                    });
                  } catch {
                    // Ignore offline error
                  }
                  await clearAnkoraLocalStorage();
                  setResetNotice("Cookie de session et préférences locales effacés.");
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--red)]/35 bg-[var(--red-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--red)] transition hover:brightness-110 active:scale-95"
              >
                <RotateCcw className="h-3 w-3" />
                Supprimer le cookie de session &amp; réinitialiser le stockage local
              </button>
              {resetNotice && (
                <p role="status" className="mt-1.5 text-[11px] font-medium text-[var(--green)]">
                  {resetNotice}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="mt-2 flex flex-wrap sm:mt-3 items-center justify-between gap-2">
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
