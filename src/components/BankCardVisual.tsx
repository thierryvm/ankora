"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Banknote, Check, Copy, Eye, EyeOff, Minus, Pencil, Plus } from "lucide-react";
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
  { value: "savings", label: "Compte Épargne", hint: "Livret / compte d'épargne" },
];

export const CARD_TIER_OPTIONS: {
  value: CardTier;
  label: string;
  swatch: string;
}[] = [
  { value: "classic", label: "Banque", swatch: "linear-gradient(135deg, #c8102e, #7b091c)" },
  { value: "black", label: "Black Metal", swatch: "linear-gradient(135deg, #2d323e, #12151c)" },
  { value: "gold", label: "Gold", swatch: "linear-gradient(135deg, #e5c158, #8c6414)" },
  { value: "platinum", label: "Platinum", swatch: "linear-gradient(135deg, #b8c2d1, #596578)" },
  { value: "rose", label: "Rose Metal", swatch: "linear-gradient(135deg, #d89b8d, #7f4b42)" },
];

const ROLE_LABELS: Record<AccountRole, string> = {
  main: "Compte principal",
  savings: "Épargne & Lissage",
  daily: "Vie courante",
  cash: "Portefeuille espèces",
  other: "Compte secondaire",
};

const ROLE_BADGES: Record<AccountRole, string> = {
  main: "DEBIT",
  savings: "ÉPARGNE",
  daily: "QUOTIDIEN",
  cash: "ESPÈCES",
  other: "COMPTE",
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
  return `${prefix ? `${prefix}••` : "••••"}  ••••  ••••  ${last4}`;
}

/** Mélange deux couleurs hexadécimales pour obtenir de vraies nuances satinées de la couleur bancaire (jamais noir brutal). */
function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const parse = (h: string): [number, number, number] | null => {
    const clean = h.trim().replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  };
  const a = parse(hexA);
  const b = parse(hexB);
  if (!a || !b) return hexA;
  const t = Math.max(0, Math.min(1, ratioB));
  const r = Math.round(a[0] * (1 - t) + b[0] * t);
  const g = Math.round(a[1] * (1 - t) + b[1] * t);
  const bl = Math.round(a[2] * (1 - t) + b[2] * t);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${bl
    .toString(16)
    .padStart(2, "0")}`;
}

/** Puce EMV réaliste brossée (or ou argent platine) avec contacts arrondis authentiques. */
function RealisticEmvChip({ silver = false }: { silver?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `emv_${uid}`;
  return (
    <svg
      viewBox="0 0 46 34"
      className="h-[30px] w-[42px] shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="46" y2="34" gradientUnits="userSpaceOnUse">
          {silver ? (
            <>
              <stop offset="0%" stopColor="#f1f5f9" />
              <stop offset="48%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#94a3b8" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#f8e39b" />
              <stop offset="45%" stopColor="#ddb347" />
              <stop offset="100%" stopColor="#b08221" />
            </>
          )}
        </linearGradient>
      </defs>
      <rect
        x="0.75"
        y="0.75"
        width="44.5"
        height="32.5"
        rx="6"
        fill={`url(#${gradId})`}
        stroke={silver ? "rgba(255,255,255,0.7)" : "rgba(255,244,204,0.65)"}
        strokeWidth="1"
      />
      {/* Contacts EMV authentiques */}
      <path
        d="M15.5 1V33M30.5 1V33M1 11.5H15.5M30.5 11.5H45M1 22.5H15.5M30.5 22.5H45M15.5 17H30.5"
        stroke={silver ? "rgba(51,65,85,0.42)" : "rgba(92,62,12,0.44)"}
        strokeWidth="1.15"
      />
      <rect
        x="17.5"
        y="9.5"
        width="11"
        height="15"
        rx="2.5"
        fill="none"
        stroke={silver ? "rgba(51,65,85,0.36)" : "rgba(92,62,12,0.38)"}
        strokeWidth="1.1"
      />
    </svg>
  );
}

/** Symbole sans-contact (NFC) officiel à 4 arcs concentriques. */
function ContactlessIcon() {
  return (
    <svg
      viewBox="0 0 20 22"
      className="h-[18px] w-[16px] shrink-0 text-white/70"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4.2 8.2a4.6 4.6 0 0 1 0 5.6M7.4 6a8.2 8.2 0 0 1 0 10M10.7 3.9a11.8 11.8 0 0 1 0 14.2M14 1.8a15.4 15.4 0 0 1 0 18.4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CardNetworkBadge({ network, tier }: { network: CardNetwork; tier: CardTier }) {
  if (network === "visa") {
    return (
      <span
        className={`font-serif text-[19px] font-black italic leading-none tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)] ${
          tier === "gold" ? "text-amber-50" : "text-white"
        }`}
      >
        VISA
      </span>
    );
  }
  if (network === "mastercard") {
    return (
      <div className="flex flex-col items-end">
        <span className="relative flex h-6 w-10 items-center">
          <span className="h-6 w-6 rounded-full bg-[#EB001B]" />
          <span className="-ml-2.5 h-6 w-6 rounded-full bg-[#F79E1B]/90 mix-blend-normal" />
        </span>
      </div>
    );
  }
  if (network === "bancontact") {
    return (
      <div className="flex items-center gap-1.5 rounded-[7px] bg-black/20 px-2 py-1 backdrop-blur-[2px]">
        <svg viewBox="0 0 28 18" className="h-3.5 w-5.5 shrink-0" fill="none">
          <path d="M2 13C6.5 13 10.5 9.5 13.5 5H3.5C2.67 5 2 5.67 2 6.5V13Z" fill="#005498" />
          <path d="M26 5C21.5 5 17.5 8.5 14.5 13H24.5C25.33 13 26 12.33 26 11.5V5Z" fill="#FFD800" />
        </svg>
        <span className="text-[9.5px] font-extrabold tracking-[0.08em] text-white/95">
          BANCONTACT
        </span>
      </div>
    );
  }
  if (network === "amex") {
    return (
      <span className="rounded-[5px] border border-white/45 bg-white/15 px-1.5 py-0.5 text-[9.5px] font-black tracking-widest text-white">
        AMEX
      </span>
    );
  }
  return (
    <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-white/75">
      Épargne BE
    </span>
  );
}

function getCardSurfaceStyle(color: string, tier: CardTier) {
  switch (tier) {
    case "black":
      return {
        background:
          "linear-gradient(135deg, #323744 0%, #1d212b 38%, #12151d 74%, #1f2430 100%)",
        boxShadow:
          "0 18px 36px -18px rgba(0,0,0,0.78), 0 4px 12px -4px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(0,0,0,0.4)",
        border: "rgba(255,255,255,0.18)",
        tierBadge: "BLACK",
        silverChip: true,
      };
    case "gold":
      return {
        background:
          "linear-gradient(135deg, #dfc065 0%, #ba912c 42%, #8d6917 78%, #6e500f 100%)",
        boxShadow:
          "0 18px 36px -18px rgba(141,105,23,0.55), 0 4px 12px -4px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,248,214,0.55), inset 0 -1px 0 rgba(0,0,0,0.25)",
        border: "rgba(255,240,185,0.42)",
        tierBadge: "GOLD",
        silverChip: false,
      };
    case "platinum":
      return {
        background:
          "linear-gradient(135deg, #9aa6b8 0%, #6d798c 42%, #475263 78%, #343d4c 100%)",
        boxShadow:
          "0 18px 36px -18px rgba(71,82,99,0.48), 0 4px 12px -4px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.48), inset 0 -1px 0 rgba(0,0,0,0.25)",
        border: "rgba(255,255,255,0.34)",
        tierBadge: "PLATINUM",
        silverChip: true,
      };
    case "rose":
      return {
        background:
          "linear-gradient(135deg, #cf9183 0%, #a86b5e 42%, #7c4940 78%, #5e352f 100%)",
        boxShadow:
          "0 18px 36px -18px rgba(124,73,64,0.48), 0 4px 12px -4px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,230,224,0.42), inset 0 -1px 0 rgba(0,0,0,0.25)",
        border: "rgba(255,224,216,0.34)",
        tierBadge: "METAL",
        silverChip: false,
      };
    default: {
      // Vraie teinte bancaire continue de bord à bord (ex. rouge Belfius, bleu Revolut, azur CBC)
      // sans jamais virer au noir ni au pastel délavé, identique en thème clair et thème sombre.
      const highlight = mixHex(color, "#ffffff", 0.1);
      const base = color;
      const midDeep = mixHex(color, "#0b1120", 0.28);
      const cornerDeep = mixHex(color, "#070b14", 0.48);
      return {
        background: `linear-gradient(132deg, ${highlight} 0%, ${base} 34%, ${midDeep} 74%, ${cornerDeep} 100%)`,
        boxShadow: `0 18px 34px -18px ${midDeep}aa, 0 6px 14px -6px rgba(15, 23, 42, 0.28), inset 0 1px 0 rgba(255,255,255,0.34), inset 0 -1px 0 rgba(0,0,0,0.24)`,
        border: "rgba(255,255,255,0.22)",
        tierBadge: null,
        silverChip: false,
      };
    }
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
  onQuickCashWithdraw?: () => void;
  onQuickCashExpense?: () => void;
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
  onQuickCashWithdraw,
  onQuickCashExpense,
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
    : `••••  ••••  ••••  ${cleanLast4 || fallbackDigits}`;

  const toggleReveal = () => {
    if (!hasIban) return;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    setRevealed((prev) => {
      const next = !prev;
      if (next) {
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
      className={`relative flex aspect-[1.586/1] w-full flex-col justify-between overflow-hidden rounded-[20px] border transition duration-200 ${
        compact ? "p-3.5" : "p-4 sm:p-5 hover:-translate-y-0.5"
      }`}
      style={{
        background: surface.background,
        boxShadow: surface.boxShadow,
        borderColor: surface.border,
      }}
    >
      {/* Motif guilloché / courbes géométriques discrètes façon vraie carte européenne */}
      <svg
        viewBox="0 0 380 240"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <circle cx="330" cy="40" r="145" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx="330" cy="40" r="195" fill="none" stroke="rgba(255,255,255,0.055)" strokeWidth="1" />
        <circle cx="30" cy="230" r="130" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
      </svg>

      {/* Reflet satiné doux de carte physique */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(120deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.04) 30%, transparent 52%, rgba(0,0,0,0.12) 100%)",
        }}
      />

      {/* Ligne 1 : Marque bancaire (haut gauche) + Type & Édition (haut droite) */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <BankLogo
            institution={institution}
            name={name || "Compte"}
            role={role}
            color={color}
            size="sm"
          />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-bold leading-tight tracking-tight text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]">
              {institution || name || "Banque"}
            </p>
            <p className="truncate text-[10.5px] font-medium text-white/75">
              {institution && name && institution.toLowerCase() !== name.toLowerCase()
                ? name
                : ROLE_LABELS[role]}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-full border border-white/20 bg-black/20 px-2.5 py-0.5 text-[9px] font-bold tracking-[0.12em] text-white/90 backdrop-blur-[4px]">
            {surface.tierBadge ?? ROLE_BADGES[role]}
          </span>
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              aria-label="Modifier ce compte"
              className="rounded-full border border-white/20 bg-black/15 p-1.5 text-white/90 backdrop-blur-[4px] transition hover:bg-black/30 active:scale-95"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Ligne 2 : Puce EMV + NFC (gauche) & Solde actuel (droite) */}
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {role === "cash" ? (
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-white/75">
                <Banknote className="h-3.5 w-3.5 text-emerald-200" />
                ARGENT LIQUIDE
              </span>
              <span className="text-[11px] font-medium text-white/80">
                Billets &amp; monnaie en poche
              </span>
            </div>
          ) : cardNetwork !== "savings" ? (
            <>
              <RealisticEmvChip silver={surface.silverChip} />
              <ContactlessIcon />
            </>
          ) : (
            <div className="flex flex-col gap-1">
              <span className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-white/65">
                COMPTE ÉPARGNE
              </span>
              {hasIban ? (
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-white/95 drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]">
                    {revealed ? formatIban(cleanIban) : displayMasked}
                  </span>
                  <button
                    type="button"
                    onClick={toggleReveal}
                    aria-label={revealed ? "Masquer l'IBAN" : "Afficher l'IBAN"}
                    className="flex h-5.5 w-5.5 items-center justify-center rounded-full bg-black/25 text-white/90 transition hover:bg-black/40 active:scale-90"
                  >
                    {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyIban}
                    aria-label="Copier l'IBAN"
                    className="flex h-5.5 w-5.5 items-center justify-center rounded-full bg-black/25 text-white/90 transition hover:bg-black/40 active:scale-90"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
              ) : (
                <span className="text-[11px] font-medium text-white/75">Livret &amp; Provisions</span>
              )}
            </div>
          )}
        </div>

        <div className="text-right">
          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-white/65">
            Solde
          </p>
          <p
            className={`display-figure mt-0.5 font-bold leading-none text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.28)] ${
              compact ? "text-[21px]" : "text-[25px] sm:text-[27px]"
            }`}
          >
            {formatEur(balance)}
          </p>
        </div>
      </div>

      {/* Ligne 3 : Numéro embossé / IBAN + Titulaire + Réseau OU Jauge Épargne OU Actions Espèces */}
      {role === "cash" ? (
        <div className="relative flex items-center gap-2">
          {onQuickCashExpense && (
            <button
              type="button"
              onClick={onQuickCashExpense}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-[11px] border border-white/25 bg-black/25 px-2.5 py-2 text-[11.5px] font-semibold text-white backdrop-blur-[6px] transition hover:bg-black/35 active:scale-[0.98]"
            >
              <Minus className="h-3.5 w-3.5 shrink-0" />
              <span>Dépense cash</span>
            </button>
          )}
          {onQuickCashWithdraw && (
            <button
              type="button"
              onClick={onQuickCashWithdraw}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-[11px] border border-white/30 bg-white/20 px-2.5 py-2 text-[11.5px] font-semibold text-white backdrop-blur-[6px] transition hover:bg-white/30 active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Retrait DAB</span>
            </button>
          )}
          {!onQuickCashExpense && !onQuickCashWithdraw && (
            <p className="text-[11px] font-medium text-white/80">
              Suivi du liquide sans double comptage
            </p>
          )}
        </div>
      ) : showSavingsBar && savingsPocket ? (
        <div className="relative space-y-1.5 rounded-[12px] border border-white/15 bg-black/25 px-3 py-2 backdrop-blur-[6px]">
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/20">
            <div style={{ width: `${savingsPocket.provPct}%` }} className="bg-[#5eead4]" />
            <div
              style={{ width: `${Math.max(0, 100 - savingsPocket.provPct)}%` }}
              className="bg-[#4ade80]"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-medium tabular-nums">
            <span className="text-[#99f6e4]">
              ● Prov. <strong className="text-white">{formatEur(savingsPocket.provisioned)}</strong>
            </span>
            <span className="text-[#86efac]">
              ● Libre <strong className="text-white">{formatEur(savingsPocket.free)}</strong>
            </span>
          </div>
        </div>
      ) : (
        <div className="relative space-y-1.5">
          {/* Numéro façon carte bancaire embossée */}
          <div className="flex items-center gap-1.5">
            <p className="truncate font-mono text-[12px] font-medium tracking-[0.16em] text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)] sm:text-[13px]">
              {revealed && hasIban ? formatIban(cleanIban) : displayMasked}
            </p>
            {hasIban && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={toggleReveal}
                  aria-label={revealed ? "Masquer l'IBAN" : "Révéler l'IBAN"}
                  title={revealed ? "Masquer" : "Afficher 15 s"}
                  className="flex h-5.5 w-5.5 items-center justify-center rounded-full bg-black/25 text-white/90 transition hover:bg-black/40 active:scale-90"
                >
                  {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={handleCopyIban}
                  aria-label="Copier l'IBAN"
                  title="Copier le numéro de compte"
                  className="flex h-5.5 w-5.5 items-center justify-center rounded-full bg-black/25 text-white/90 transition hover:bg-black/40 active:scale-90"
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-emerald-300" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Pied de carte : Nom du compte façon titulaire + Logo réseau */}
          <div className="flex items-end justify-between gap-2">
            <p className="truncate text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/80">
              {name || "Compte bancaire"}
            </p>
            <div className="shrink-0">
              <CardNetworkBadge network={cardNetwork} tier={cardTier} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
