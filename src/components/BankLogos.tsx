"use client";

import { Wallet, PiggyBank, CreditCard, Landmark, Banknote } from "lucide-react";
import type { AccountRole } from "@/lib/types";

interface BankLogoProps {
  institution: string;
  name: string;
  role: AccountRole;
  color: string;
  size?: "sm" | "md";
}

function matchBankKey(institution: string, name: string): string | null {
  const txt = `${institution} ${name}`.toLowerCase();
  if (txt.includes("belfius")) return "belfius";
  if (txt.includes("revolut")) return "revolut";
  if (txt.includes("bourso")) return "boursobank";
  if (txt.includes("crédit agricole") || txt.includes("credit agricole")) return "credit_agricole";
  if (txt.includes("société générale") || txt.includes("societe generale") || /\bsg\b/.test(txt)) return "sg";
  if (txt.includes("crédit mutuel") || txt.includes("credit mutuel")) return "credit_mutuel";
  if (txt.includes("banque postale") || txt.includes("laposte")) return "banque_postale";
  if (txt.includes("caisse d'épargne") || txt.includes("caisse d'epargne") || txt.includes("caisse depargne")) return "caisse_epargne";
  if (txt.includes("banque populaire") || txt.includes("bred")) return "banque_populaire";
  if (txt.includes("fortuneo")) return "fortuneo";
  if (txt.includes("lcl")) return "lcl";
  if (/\bcic\b/.test(txt)) return "cic";
  if (txt.includes("postfinance")) return "postfinance";
  if (/\bubs\b/.test(txt)) return "ubs";
  if (txt.includes("spuerkeess") || txt.includes("bcee")) return "spuerkeess";
  if (txt.includes("bnp") || txt.includes("fortis")) return "bnp";
  if (txt.includes("ing")) return "ing";
  if (txt.includes("kbc") || txt.includes("cbc")) return "kbc";
  if (txt.includes("argenta")) return "argenta";
  if (txt.includes("crelan") || txt.includes("axa")) return "crelan";
  if (txt.includes("beobank")) return "beobank";
  if (txt.includes("keytrade")) return "keytrade";
  if (txt.includes("hello")) return "hello";
  if (txt.includes("n26")) return "n26";
  if (txt.includes("wise")) return "wise";
  if (txt.includes("paypal")) return "paypal";
  if (txt.includes("trade")) return "trade";
  return null;
}

export function BankLogo({ institution, name, role, color, size = "md" }: BankLogoProps) {
  const bankKey = matchBankKey(institution, name);
  const dim = size === "sm" ? "h-8 w-8 rounded-[10px]" : "h-11 w-11 rounded-[14px]";

  const renderMark = () => {
    switch (bankKey) {
      case "belfius":
        // Emblème "=" stylisé Belfius (barres asymétriques blanches)
        return (
          <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none">
            <rect x="7" y="10.5" width="22" height="5" rx="2.5" fill="#ffffff" />
            <rect x="7" y="20.5" width="16" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.92" />
            <circle cx="26.5" cy="23" r="2.5" fill="#ffd60a" />
          </svg>
        );
      case "revolut":
        return (
          <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none">
            <path
              d="M11 8H20.5C24.5 8 27 10.2 27 13.8C27 16.7 25.2 18.8 22.4 19.4L27.5 28H22.2L17.8 20H15.2V28H11V8ZM15.2 11.6V16.6H19.9C21.6 16.6 22.7 15.6 22.7 14.1C22.7 12.5 21.6 11.6 19.9 11.6H15.2Z"
              fill="#ffffff"
            />
          </svg>
        );
      case "bnp":
        return (
          <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none">
            <path d="M9 22C13 17 17 15 26 11C21 15 17 19 13 25L9 22Z" fill="#ffffff" />
            <path d="M13 13C16 11.5 19.5 11 23 11C20 13.5 17 15 14 16L13 13Z" fill="#ffffff" fillOpacity="0.85" />
            <circle cx="24" cy="22" r="2" fill="#ffffff" />
          </svg>
        );
      case "ing":
        return (
          <span className="text-[13px] font-black tracking-tight text-white">ING</span>
        );
      case "kbc":
        return (
          <span className="text-[12px] font-black tracking-tight text-white">
            {`${institution} ${name}`.toLowerCase().includes("cbc") ? "CBC" : "KBC"}
          </span>
        );
      case "argenta":
        return (
          <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none">
            <path d="M18 7L28 27H23L18 16.5L13 27H8L18 7Z" fill="#ffffff" />
            <circle cx="18" cy="24.5" r="2.2" fill="#ffffff" />
          </svg>
        );
      case "crelan":
        return <span className="text-[14px] font-black text-white">CR</span>;
      case "beobank":
        return <span className="text-[12px] font-black tracking-tight text-white">beo</span>;
      case "keytrade":
        return <span className="text-[13px] font-black text-white">KT</span>;
      case "hello":
        return <span className="text-[11px] font-black text-white">Hello</span>;
      case "n26":
        return <span className="text-[12px] font-black tracking-tight text-white">N26</span>;
      case "wise":
        return (
          <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none">
            <path d="M9 12H27L22.5 18L26 24H15L18.5 18H12L9 12Z" fill="#ffffff" />
          </svg>
        );
      case "paypal":
        return <span className="text-[15px] font-black italic text-white">P</span>;
      case "trade":
        return <span className="text-[13px] font-black text-white">TR</span>;
      case "boursobank":
        return <span className="text-[13px] font-black tracking-tight text-white">BB</span>;
      case "credit_agricole":
        return <span className="text-[13px] font-black tracking-tight text-white">CA</span>;
      case "sg":
        return <span className="text-[13px] font-black tracking-tight text-white">SG</span>;
      case "credit_mutuel":
        return <span className="text-[13px] font-black tracking-tight text-white">CM</span>;
      case "cic":
        return <span className="text-[12px] font-black tracking-tight text-white">CIC</span>;
      case "lcl":
        return <span className="text-[12px] font-black tracking-tight text-white">LCL</span>;
      case "banque_postale":
        return <span className="text-[11px] font-black tracking-tight text-white">LBP</span>;
      case "fortuneo":
        return <span className="text-[13px] font-black tracking-tight text-white">FT</span>;
      case "caisse_epargne":
        return <span className="text-[13px] font-black tracking-tight text-white">CE</span>;
      case "banque_populaire":
        return <span className="text-[13px] font-black tracking-tight text-white">BP</span>;
      case "postfinance":
        return <span className="text-[13px] font-black tracking-tight text-white">PF</span>;
      case "ubs":
        return <span className="text-[12px] font-black tracking-tight text-white">UBS</span>;
      case "spuerkeess":
        return <span className="text-[10px] font-black tracking-tight text-white">BCEE</span>;
      default:
        if (role === "cash") return <Banknote className="h-5 w-5 text-white" />;
        if (role === "savings") return <PiggyBank className="h-5 w-5 text-white" />;
        if (role === "daily") return <CreditCard className="h-5 w-5 text-white" />;
        if (role === "main") return <Landmark className="h-5 w-5 text-white" />;
        return <Wallet className="h-5 w-5 text-white" />;
    }
  };

  return (
    <span
      className={`flex shrink-0 items-center justify-center border border-white/20 text-white shadow-lg ${dim}`}
      style={{
        background: `linear-gradient(145deg, ${color}, ${color}cc)`,
        boxShadow: `0 10px 22px -8px ${color}aa, inset 0 1px 0 rgba(255,255,255,0.28)`,
      }}
    >
      {renderMark()}
    </span>
  );
}
