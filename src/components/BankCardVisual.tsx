"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Eye, EyeOff, Pencil, Wifi } from "lucide-react";
import { BankLogo } from "./BankLogos";
import { formatEur } from "@/lib/budget";
import type { AccountRole, CardNetwork, CardTier } from "@/lib/types";

export const CARD_NETWORK_OPTIONS: {
  value: CardNetwork;
  label: string;
  hint: string;
}[] = [
  { value: "bancontact", label: "Bancontact", hint: "Carte de débit belge classique" },
  { value: "visa", label: "Visa", hint: "Visa Debit / Credit / Gold / Black" },
  { value: "mastercard", label: "Mastercard", hint: "Mastercard / Revolut / Belfius Red" },
  { value: "amex", label: "American Express", hint: "Amex Green / Gold / Platinum" },
  { value: "savings", label: "Compte Épargne", hint: "Sans carte de paiement" },
];

export const CARD_TIER_OPTIONS: {
  value: CardTier;
  label: string;
  swatch: string;
}[] = [
  { value: "classic", label: "Banque", swatch: "linear-gradient(135deg, #14b8a6, #0f172a)" },
  { value: "black", label: "Black Metal", swatch: "linear-gradient(135deg, #272b36, #090a0e)" },
  { value: "gold", label: "Gold", swatch: "linear-gradient(135deg, #e5c158, #7c5a10)" },
  { value: "platinum", label: "Platinum", swatch: "linear-gradient(135deg, #9aa5b6, #353d4b)" },
  { value: "rose", label: "Rose Metal", swatch: "linear-gradient(135deg, #dba091, #6b3c35)" },
];

const ROLE_LABELS: Record<AccountRole, string> = {
  main: "Principal",
  savings: "Épargne & Lissage",
  daily: "Vie courante",
  other: "Compte secondaire",
};

const ROLE_BADGES: Record<AccountRole, string> = {
  main: "PRINCIPAL",
  savings: "ÉPARGNE",
  daily: "QUOTIDIEN",
  other: "SECONDAIRE",
};

export function formatIban(raw: string): string {
  const clean = raw.replace(/\s+/g, "").toUpperCase();
  return clean.replace(/(.{4})/g, "$1 ").trim();
}

export function maskIban(raw: string): string {
  const clean = raw.replace(/\s+/g, "").toUpperCase();
  if (clean.length <= 4) return clean;
  const prefix = /^[A-Z]{2}/.test(clean) ? clean.slice(0, 2) : "";
  const last4 = clean.slice(-4);
  return `${prefix ? `${prefix}••` : "••••"} •••• •••• ${last4}`;
}

function CardNetworkBadge({ network, tier }: { network: CardNetwork; tier: CardTier }) {
  if (network === "visa") {
    return (
      <div className="flex items-center gap-1">
        <span
          className={`font-serif text-[17px] font-black italic tracking-tight ${
            tier === "gold" ? "text-amber-100" : "text-white"
          }`}
        >
          VISA
        </span>
      </div>
    );
  }
  if (network === "mastercard") {
    return (
      <div className="flex items-center gap-1.5">
        <span className="relative flex h-5 w-8 items-center">
          <span className="h-5 w-5 rounded-full bg-[#EB001B]/95" />
          <span className="-ml-2 h-5 w-5 rounded-full bg-[#F79E1B]/90" />
        </span>
      </div>
    );
  }
  if (network === "bancontact") {
    return (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 28 18" className="h-4 w-6" fill="none">
          <path d="M2 13C6.5 13 10.5 9.5 13.5 5H3.5C2.67 5 2 5.67 2 6.5V13Z" fill="#005498" />
          <path d="M26 5C21.5 5 17.5 8.5 14.5 13H24.5C25.33 13 26 12.33 26 11.5V5Z" fill="#FFD800" />
        </svg>
        <span className="text-[10px] font-bold tracking-wider text-white/80">BANCONTACT</span>
      </div>
    );
  }
  if (network === "amex") {
    return (
      <span className="rounded-[4px] border border-white/40 bg-sky-500/30 px-1.5 py-0.5 text-[9px] font-black tracking-widest text-white">
        AMEX
      </span>
    );
  }
  return (
    <span className="text-[10px] font-bold tracking-widest text-white/65">ÉPARGNE BE</span>
  );
}

function getCardSurfaceStyle(color: string, tier: CardTier) {
  switch (tier) {
    case "black":
      return {
        background:
          "linear-gradient(135deg, #272b35 0%, #14171f 36%, #0b0d12 72%, #191d26 100%)",
        boxShadow:
          "0 22px 44px -20px rgba(0,0,0,0.92), inset 0 1px 0 rgba(255,255,255,0.26)",
        glow: "rgba(255,255,255,0.12)",
        border: "rgba(255,255,255,0.22)",
        tierBadge: "BLACK",
      };
    case "gold":
      return {
        background:
          "linear-gradient(135deg, #d4af37 0%, #a57c1b 38%, #5e4309 78%, #2e2005 100%)",
        boxShadow:
          "0 22px 44px -20px rgba(212,175,55,0.55), inset 0 1px 0 rgba(255,244,196,0.45)",
        glow: "rgba(253,224,71,0.35)",
        border: "rgba(253,230,138,0.38)",
        tierBadge: "GOLD",
      };
    case "platinum":
      return {
        background:
          "linear-gradient(135deg, #8e9aaf 0%, #525d70 40%, #272e3b 78%, #161a23 100%)",
        boxShadow:
          "0 22px 44px -20px rgba(148,163,184,0.48), inset 0 1px 0 rgba(255,255,255,0.42)",
        glow: "rgba(226,232,240,0.28)",
        border: "rgba(226,232,240,0.34)",
        tierBadge: "PLATINUM",
      };
    case "rose":
      return {
        background:
          "linear-gradient(135deg, #c98a7c 0%, #8f574d 40%, #452725 78%, #1e1112 100%)",
        boxShadow:
          "0 22px 44px -20px rgba(201,138,124,0.5), inset 0 1px 0 rgba(255,224,216,0.38)",
        glow: "rgba(244,180,165,0.3)",
        border: "rgba(255,214,204,0.32)",
        tierBadge: "METAL",
      };
    default:
      // Fond opaque sombre sous le dégradé couleur banque : préserve 100 % la fidélité
      // des couleurs (Belfius rouge, Revolut bleu, CBC cyan…) en thème clair comme en thème sombre !
      return {
        background: `linear-gradient(135deg, ${color}eb 0%, ${color}9e 38%, rgba(15, 20, 30, 0.94) 76%, #080b12 100%), #0d111a`,
        boxShadow: `0 20px 42px -20px ${color}66, 0 6px 16px -8px rgba(15, 23, 42, 0.32), inset 0 1px 0 rgba(255,255,255,0.26)`,
        glow: `${color}44`,
        border: "rgba(255,255,255,0.2)",
        tierBadge: null,
      };
  }
}

interface BankCardVisualProps {
  name: string;
  role: AccountRole;
  institution: string;
  balance: number;
  color: string;
  cardNetwork: CardNetwork;
  cardTier: CardTier;
  iban?: string;
  cardLast4?: string;
  fallbackIndex?: number;
  savingsPocket?: {
    provPct: number;
    provisioned: number;
    free: number;
  };
  onEdit?: () => void;
  compact?: boolean;
}

export function BankCardVisual({
  name,
  role,
  institution,
  balance,
  color,
  cardNetwork,
  cardTier,
  iban = "",
  cardLast4 = "",
  fallbackIndex = 0,
  savingsPocket,
  onEdit,
  compact = false,
}: BankCardVisualProps) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  const surface = getCardSurfaceStyle(color, cardTier);
  const cleanIban = iban.replace(/\s+/g, "").toUpperCase();
  const hasIban = cleanIban.length >= 6;
  const cleanLast4 = cardLast4.replace(/\D/g, "").slice(-4);
  const fallbackDigits = String(4102 + fallbackIndex * 1739).slice(-4);
  const displayMasked = hasIban
    ? maskIban(cleanIban)
    : `•••• •••• •••• ${cleanLast4 || fallbackDigits}`;

  const toggleReveal = () => {
    if (!hasIban) return;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    setRevealed((prev) => {
      const next = !prev;
      if (next) {
        // Re-masquage automatique sécurisé après 15 secondes
        hideTimerRef.current = setTimeout(() => setRevealed(false), 15000);
      }
      return next;
    });
  };

  const handleCopyIban = async () => {
    if (!hasIban) return;
    try {
      await navigator.clipboard.writeText(formatIban(cleanIban));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors on non-https contexts
    }
  };

  const showSavingsBar = Boolean(savingsPocket && role === "savings");

  return (
    <div
      className={`relative flex aspect-[1.586/1] w-full flex-col justify-between overflow-hidden rounded-[24px] border transition duration-200 ${
        compact ? "p-3.5" : "p-4 sm:p-5 hover:-translate-y-0.5"
      }`}
      style={{
        background: surface.background,
        boxShadow: surface.boxShadow,
        borderColor: surface.border,
      }}
    >
      {/* Reflet métallique diagonal réaliste */}
      <div
        className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full blur-2xl"
        style={{ backgroundColor: surface.glow }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          background:
            "linear-gradient(115deg, rgba(255,255,255,0.24) 0%, transparent 32%, transparent 68%, rgba(255,255,255,0.12) 100%)",
        }}
      />

      {/* Ligne supérieure : Logo banque + Nom + Badge gamme/rôle + Crayon */}
      <div className="relative flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <BankLogo
            institution={institution}
            name={name || "Compte"}
            role={role}
            color={color}
            size="sm"
          />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold leading-tight tracking-tight text-white">
              {name || "Nouveau compte"}
            </p>
            <p className="truncate text-[11px] text-white/65">
              {institution || ROLE_LABELS[role]}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-full border border-white/15 bg-black/35 px-2 py-0.5 text-[9px] font-bold tracking-wider text-white/85 backdrop-blur-md">
            {surface.tierBadge ?? ROLE_BADGES[role]}
          </span>
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              aria-label="Modifier ce compte"
              className="rounded-full border border-white/15 bg-white/10 p-1.5 text-white/85 backdrop-blur-md transition hover:bg-white/20 active:scale-95"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Zone centrale : Puce EMV (sauf épargne pure) + Sans contact + Solde net */}
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {cardNetwork !== "savings" ? (
            <>
              <svg viewBox="0 0 42 30" className="h-7 w-10 shrink-0 drop-shadow" fill="none">
                <rect
                  x="0.5"
                  y="0.5"
                  width="41"
                  height="29"
                  rx="5.5"
                  fill={cardTier === "platinum" ? "#cbd5e1" : "#e6be53"}
                  stroke="rgba(255,255,255,0.45)"
                />
                <path
                  d="M14 1V29M28 1V29M1 10.5H14M28 10.5H41M1 19.5H14M28 19.5H41"
                  stroke="rgba(75,55,15,0.42)"
                  strokeWidth="1.2"
                />
              </svg>
              <Wifi className="h-4 w-4 rotate-90 text-white/45" />
            </>
          ) : hasIban ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleReveal}
                aria-label={revealed ? "Masquer le numéro IBAN" : "Afficher le numéro IBAN"}
                className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/35 px-2.5 py-1 text-[10px] font-semibold text-white/90 backdrop-blur-md transition active:scale-95"
              >
                {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                <span className="font-mono">{revealed ? formatIban(cleanIban) : displayMasked}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyIban}
                aria-label="Copier l'IBAN"
                className="flex h-6 w-6 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white/85 backdrop-blur-md transition active:scale-90"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              </button>
            </div>
          ) : (
            <span className="rounded-full border border-white/15 bg-black/25 px-2.5 py-1 text-[10px] font-semibold text-white/65">
              Livret & Provisions
            </span>
          )}
        </div>

        <p
          className={`display-figure text-right font-bold leading-none text-white ${
            compact ? "text-[22px]" : "text-[26px] sm:text-[28px]"
          }`}
        >
          {formatEur(balance)}
        </p>
      </div>

      {/* Pied de carte uniforme : Double poche (Épargne) OU IBAN masqué + Œil + Copier + Logo réseau */}
      {showSavingsBar && savingsPocket ? (
        <div className="relative space-y-1.5 rounded-[12px] border border-white/12 bg-black/35 px-3 py-2 backdrop-blur-md">
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div style={{ width: `${savingsPocket.provPct}%` }} className="bg-[var(--brand-strong)]" />
            <div
              style={{ width: `${Math.max(0, 100 - savingsPocket.provPct)}%` }}
              className="bg-[var(--green)]"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-[var(--brand-strong)]">
              ● Prov. <strong className="text-white">{formatEur(savingsPocket.provisioned)}</strong>
            </span>
            <span className="text-[var(--green)]">
              ● Libre <strong className="text-white">{formatEur(savingsPocket.free)}</strong>
            </span>
          </div>
        </div>
      ) : (
        <div className="relative flex items-center justify-between gap-2 text-white/85">
          <div className="flex min-w-0 items-center gap-1.5">
            <p className="truncate font-mono text-[11px] tracking-[0.12em] sm:text-[12px]">
              {revealed && hasIban ? formatIban(cleanIban) : displayMasked}
            </p>
            {hasIban && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={toggleReveal}
                  aria-label={revealed ? "Masquer l'IBAN" : "Révéler l'IBAN"}
                  title={revealed ? "Masquer" : "Afficher 15 s"}
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white/90 backdrop-blur-md transition hover:bg-white/20 active:scale-90"
                >
                  {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={handleCopyIban}
                  aria-label="Copier l'IBAN"
                  title="Copier le numéro de compte"
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white/90 backdrop-blur-md transition hover:bg-white/20 active:scale-90"
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="shrink-0">
            <CardNetworkBadge network={cardNetwork} tier={cardTier} />
          </div>
        </div>
      )}
    </div>
  );
}
