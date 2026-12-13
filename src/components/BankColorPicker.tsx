"use client";

import { Check, Palette, Sparkles } from "lucide-react";

export interface BankPreset {
  id: string;
  name: string;
  short: string;
  color: string;
  keywords: string[];
}

export const BANK_PRESETS: BankPreset[] = [
  // Belgique & Benelux
  { id: "belfius", name: "Belfius", short: "Belfius", color: "#C8102E", keywords: ["belfius"] },
  { id: "bnp", name: "BNP Paribas", short: "BNP Paribas", color: "#00915A", keywords: ["bnp", "fortis"] },
  { id: "ing", name: "ING", short: "ING", color: "#FF6200", keywords: ["ing"] },
  { id: "kbc", name: "CBC / KBC", short: "CBC / KBC", color: "#00AEEF", keywords: ["kbc", "cbc"] },
  { id: "argenta", name: "Argenta", short: "Argenta", color: "#43B02A", keywords: ["argenta"] },
  { id: "crelan", name: "Crelan", short: "Crelan", color: "#008752", keywords: ["crelan", "axa"] },
  { id: "beobank", name: "Beobank", short: "Beobank", color: "#D91C5C", keywords: ["beobank"] },
  { id: "keytrade", name: "Keytrade Bank", short: "Keytrade", color: "#1D4ED8", keywords: ["keytrade"] },
  { id: "hello", name: "Hello bank!", short: "Hello bank!", color: "#009FE3", keywords: ["hello"] },
  // France, Suisse & Luxembourg
  { id: "boursobank", name: "BoursoBank", short: "BoursoBank", color: "#1E293B", keywords: ["boursobank", "boursorama", "bourso"] },
  { id: "credit_agricole", name: "Crédit Agricole", short: "Crédit Agricole", color: "#007D8F", keywords: ["crédit agricole", "credit agricole"] },
  { id: "sg", name: "Société Générale", short: "Société Gén.", color: "#E60028", keywords: ["société générale", "societe generale"] },
  { id: "credit_mutuel", name: "Crédit Mutuel", short: "Crédit Mutuel", color: "#004A99", keywords: ["crédit mutuel", "credit mutuel"] },
  { id: "cic", name: "CIC", short: "CIC", color: "#003D7A", keywords: ["cic"] },
  { id: "lcl", name: "LCL", short: "LCL", color: "#1E3A8A", keywords: ["lcl"] },
  { id: "banque_postale", name: "La Banque Postale", short: "Banque Postale", color: "#004E9E", keywords: ["banque postale", "laposte"] },
  { id: "fortuneo", name: "Fortuneo", short: "Fortuneo", color: "#111827", keywords: ["fortuneo"] },
  { id: "caisse_epargne", name: "Caisse d'Épargne", short: "Caisse d'Ép.", color: "#C8102E", keywords: ["caisse d'épargne", "caisse d'epargne", "caisse depargne"] },
  { id: "banque_populaire", name: "Banque Populaire", short: "Banque Pop.", color: "#005AA0", keywords: ["banque populaire", "bred"] },
  { id: "postfinance", name: "PostFinance", short: "PostFinance", color: "#CA8A04", keywords: ["postfinance"] },
  { id: "ubs", name: "UBS", short: "UBS", color: "#B91C1C", keywords: ["ubs"] },
  { id: "spuerkeess", name: "Spuerkeess (BCEE)", short: "Spuerkeess", color: "#00539F", keywords: ["spuerkeess", "bcee"] },
  // Néobanques & international
  { id: "revolut", name: "Revolut", short: "Revolut", color: "#0075EB", keywords: ["revolut"] },
  { id: "n26", name: "N26", short: "N26", color: "#36A18B", keywords: ["n26"] },
  { id: "wise", name: "Wise", short: "Wise", color: "#65A30D", keywords: ["wise", "transferwise"] },
  { id: "paypal", name: "PayPal", short: "PayPal", color: "#003087", keywords: ["paypal"] },
  { id: "traderepublic", name: "Trade Republic", short: "Trade Rep.", color: "#3F3F46", keywords: ["trade republic", "trade"] },
];

const APPLE_COLORS = [
  "#14b8a6",
  "#30d158",
  "#0a84ff",
  "#5e5ce6",
  "#bf5af2",
  "#ff375f",
  "#ff453a",
  "#ff9f0a",
  "#ffd60a",
  "#64d2ff",
];

export function detectBankPreset(text: string): BankPreset | null {
  const norm = text.toLowerCase().trim();
  if (norm.length < 2) return null;
  for (const bank of BANK_PRESETS) {
    if (bank.keywords.some((kw) => norm.includes(kw))) {
      return bank;
    }
  }
  return null;
}

interface BankColorPickerProps {
  color: string;
  onChangeColor: (hex: string) => void;
  onSelectBankPreset?: (bank: BankPreset) => void;
  detectedBank?: BankPreset | null;
}

export function BankColorPicker({
  color,
  onChangeColor,
  onSelectBankPreset,
  detectedBank,
}: BankColorPickerProps) {
  return (
    <div className="space-y-3 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-primary)]">
          <Palette className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
          Couleur officielle banque ou personnalisée
        </span>
        <span
          className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-mono text-[var(--text-secondary)]"
        >
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
          {color.toUpperCase()}
        </span>
      </div>

      {detectedBank && detectedBank.color.toLowerCase() !== color.toLowerCase() && (
        <button
          type="button"
          onClick={() => {
            onChangeColor(detectedBank.color);
            onSelectBankPreset?.(detectedBank);
          }}
          className="flex w-full items-center justify-between gap-2 rounded-[12px] bg-[var(--brand-soft)] px-3 py-2 text-[12px] font-medium text-[var(--brand-strong)] transition active:scale-[0.99]"
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            Appliquer la couleur officielle {detectedBank.name}
          </span>
          <span
            className="h-4 w-4 rounded-full border border-white/30"
            style={{ backgroundColor: detectedBank.color }}
          />
        </button>
      )}

      {/* Banques francophones & néobanques */}
      <div>
        <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
          Banques francophones & néobanques (BE, FR, CH, LU)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {BANK_PRESETS.map((bank) => {
            const active = bank.color.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={bank.id}
                type="button"
                onClick={() => {
                  onChangeColor(bank.color);
                  onSelectBankPreset?.(bank);
                }}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition active:scale-95 ${
                  active
                    ? "border-white/50 bg-[var(--bg-control)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: bank.color }}
                />
                {bank.short}
                {active && <Check className="h-3 w-3 text-[var(--brand-strong)]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Palette Apple + Couleur sur mesure */}
      <div className="border-t border-[var(--border-subtle)] pt-2.5">
        <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
          Nuances Apple & couleur sur mesure
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {APPLE_COLORS.map((hex) => {
            const active = hex.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                onClick={() => onChangeColor(hex)}
                aria-label={`Couleur ${hex}`}
                style={{ backgroundColor: hex }}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition active:scale-90 ${
                  active ? "ring-2 ring-white ring-offset-2 ring-offset-[#1c1d21]" : ""
                }`}
              >
                {active && <Check className="h-3.5 w-3.5 text-white stroke-[3]" />}
              </button>
            );
          })}

          {/* Sélecteur libre + saisie hex */}
          <label className="ml-auto flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]">
            <input
              type="color"
              value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : "#14b8a6"}
              onChange={(e) => onChangeColor(e.target.value)}
              className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            Personnalisée
          </label>
        </div>
      </div>
    </div>
  );
}
