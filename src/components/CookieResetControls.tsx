"use client";

import { useState } from "react";
import { CheckCircle2, RotateCcw, Trash2 } from "lucide-react";

const LOCAL_KEYS = [
  "ankora_cookie_notice_v1",
  "ankora_dismissed_notifs_v1",
  "ankora_theme",
  "ankora_active_tab",
  "ankora_merchant_rules_v1",
];

export async function clearAnkoraLocalStorage(): Promise<void> {
  try {
    for (const key of LOCAL_KEYS) {
      window.localStorage.removeItem(key);
    }
    // Vide aussi le cache hors-ligne IndexedDB et le cache SW éventuel
    if ("indexedDB" in window && typeof window.indexedDB.deleteDatabase === "function") {
      window.indexedDB.deleteDatabase("ankora-offline-v1");
    }
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "ANKORA_CLEAR_CACHE" });
    }
  } catch {
    // Ignore storage restrictions
  }
}

export function CookieResetControls() {
  const [busy, setBusy] = useState<"prefs" | "all" | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const handleResetPrefs = async () => {
    setBusy("prefs");
    setStatus(null);
    await clearAnkoraLocalStorage();
    setBusy(null);
    setStatus("Préférences locales et cache hors-ligne supprimés sur cet appareil.");
  };

  const handleDeleteSessionAndCookies = async () => {
    setBusy("all");
    setStatus(null);
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {
      // Continue local cleanup even if offline
    }
    await clearAnkoraLocalStorage();
    setBusy(null);
    setStatus(
      "Cookie de session (ankora_session), préférences locales et cache hors-ligne supprimés."
    );
  };

  return (
    <div className="space-y-2.5 pt-1">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleResetPrefs}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-2 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-95 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
          {busy === "prefs"
            ? "Réinitialisation..."
            : "Réinitialiser mes préférences locales"}
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={handleDeleteSessionAndCookies}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--red)]/35 bg-[var(--red-soft)] px-3.5 py-2 text-[12px] font-semibold text-[var(--red)] transition hover:brightness-110 active:scale-95 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {busy === "all"
            ? "Suppression en cours..."
            : "Supprimer cookie de session + stockage"}
        </button>
      </div>

      {status && (
        <p
          role="status"
          className="flex items-center gap-1.5 rounded-[12px] border border-[var(--green)]/30 bg-[var(--green-soft)] px-3 py-2 text-[12px] font-medium text-[var(--green)]"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{status}</span>
        </p>
      )}
    </div>
  );
}
