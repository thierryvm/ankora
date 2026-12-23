"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { startAuthentication } from "@simplewebauthn/browser";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  LogIn,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Wallet,
  X,
  AlertTriangle,
  Globe,
  Ban,
} from "lucide-react";
import { keepFocusInside } from "@/lib/focus-trap";
import { LANDING_FAQ_ITEMS } from "@/lib/seo";
import { AnkoraLogoMark } from "./AnkoraLogo";
import { LandingPhonePreview } from "./LandingPhonePreview";
import { LandingBentoShowcase } from "./LandingBentoShowcase";

interface LandingAndAuthProps {
  isAuthenticated?: boolean;
  defaultOpenAuth?: "login" | "register" | null;
  googleEnabled?: boolean;
  initialAuthError?: string | null;
  initialPending2fa?: { challengeToken: string; email: string } | null;
}

function GoogleLogoGlyph() {
  return (
    <svg
      className="h-[18px] w-[18px] shrink-0"
      viewBox="0 0 48 48"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6 8-11.3 8a12 12 0 1 1 0-24c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 24 4a20 20 0 1 0 19.6 16.5Z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 6.3 14.7Z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 10-2 13.6-5.2l-6.3-5.3A12 12 0 0 1 12.7 28l-6.6 5A20 20 0 0 0 24 44Z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4 5.5l6.3 5.3C41.8 35.6 44 30.2 44 24c0-1.2-.1-2.3-.4-3.5Z"
      />
    </svg>
  );
}

const SIM_PRESETS = [
  { id: "solo", label: "Solo · 2\u00A0100\u00A0€", income: 2100, fixed: 1200, annual: 600 },
  { id: "standard", label: "Standard · 2\u00A0600\u00A0€", income: 2600, fixed: 1450, annual: 720 },
  { id: "confort", label: "Confort · 3\u00A0200\u00A0€", income: 3200, fixed: 1650, annual: 960 },
  { id: "couple", label: "Couple · 4\u00A0400\u00A0€", income: 4400, fixed: 2250, annual: 1320 },
];

function fmtEur(n: number): string {
  return new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  })
    .format(n)
    .replace(/\u202F/g, "\u00A0")
    .replace(/ €/g, "\u00A0€");
}

function InteractiveDonut({
  segments,
  centerTop,
  centerBig,
  centerSub,
  activeSeg,
  onHoverSeg,
}: {
  segments: { id: string; value: number; color: string; label: string }[];
  centerTop: string;
  centerBig: string;
  centerSub: string;
  activeSeg: string | null;
  onHoverSeg: (id: string | null) => void;
}) {
  const total = Math.max(
    1,
    segments.reduce((s, seg) => s + Math.max(0, seg.value), 0)
  );
  const r = 62;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="relative mx-auto flex h-48 w-48 items-center justify-center sm:h-52 sm:w-52">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(20,184,166,0.2)_0%,transparent_70%)] blur-xl"
      />
      <svg viewBox="0 0 160 160" className="relative h-full w-full -rotate-90 drop-shadow-2xl">
        <circle
          cx="80"
          cy="80"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth="14"
        />
        {segments.map((seg) => {
          const ratio = Math.max(0, seg.value) / total;
          const dash = Math.max(0, ratio * circ - 4);
          const strokeDashoffset = -offset;
          offset += ratio * circ;
          if (dash <= 0.5) return null;
          const isHighlighted = activeSeg === seg.id;
          const isDimmed = activeSeg !== null && activeSeg !== seg.id;
          return (
            <circle
              key={seg.id}
              cx="80"
              cy="80"
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth={isHighlighted ? "17" : "14"}
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circ}`}
              strokeDashoffset={strokeDashoffset}
              opacity={isDimmed ? 0.32 : 1}
              onMouseEnter={() => onHoverSeg(seg.id)}
              onMouseLeave={() => onHoverSeg(null)}
              className="cursor-pointer transition-all duration-300 ease-out"
            />
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
          {centerTop}
        </span>
        <span className="display-figure mt-0.5 text-[28px] font-bold leading-none text-white">
          {centerBig}
        </span>
        <span className="mt-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-sky-300 tabular-nums">
          {centerSub}
        </span>
      </div>
    </div>
  );
}

export function LandingAndAuth({
  isAuthenticated = false,
  defaultOpenAuth = null,
  googleEnabled = false,
  initialAuthError = null,
  initialPending2fa = null,
}: LandingAndAuthProps) {
  const [authModal, setAuthModal] = useState<"login" | "register" | null>(defaultOpenAuth);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [googleRedirecting, setGoogleRedirecting] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [authError, setAuthError] = useState<string | null>(initialAuthError);

  useEffect(() => {
    setPasskeySupported(
      typeof window !== "undefined" && typeof window.PublicKeyCredential !== "undefined"
    );
  }, []);
  const [pending2fa, setPending2fa] = useState<{ challengeToken: string; email: string } | null>(
    initialPending2fa
  );
  const [totpCode, setTotpCode] = useState("");
  const [useBackupCode, setUseBackupCode] = useState(false);
  const authPanelRef = useRef<HTMLDivElement>(null);
  const otpInputRef = useRef<HTMLInputElement>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [vvBox, setVvBox] = useState<{ top: number; height: number } | null>(null);

  // Focus automatique sur le champ 2FA lors du passage à l'étape 2
  useEffect(() => {
    if (pending2fa) {
      const id = window.setTimeout(() => otpInputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [pending2fa, useBackupCode]);

  // Fermeture au clavier (Échap) conforme accessibilité modale
  useEffect(() => {
    if (!authModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAuthModal(null);
        setPending2fa(null);
      } else if (e.key === "Tab" && authPanelRef.current) {
        keepFocusInside(e, authPanelRef.current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authModal]);

  // Keyboard and screen reader users enter the window when it opens, and return to its button after
  const authOpen = authModal !== null;
  useEffect(() => {
    if (!authOpen) return;
    const opener = document.activeElement;
    const panel = authPanelRef.current;
    if (panel && !panel.contains(opener)) panel.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [authOpen]);

  // Sur iOS Safari / PWA, le clavier ne réduit pas toujours le viewport fixe :
  // on cale la modale directement sur window.visualViewport pour qu'elle reste 100 % visible au-dessus du clavier.
  useEffect(() => {
    if (!authModal || typeof window === "undefined") {
      setVvBox(null);
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => {
      setVvBox({ top: Math.max(0, Math.round(vv.offsetTop)), height: Math.round(vv.height) });
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
    };
  }, [authModal]);

  // Simulateur interactif avancé (saisie clavier directe + curseur + boutons -/+)
  const [simIncome, setSimIncome] = useState(2600);
  const [simFixed, setSimFixed] = useState(1450);
  const [simAnnual, setSimAnnual] = useState(720);
  const [activeSeg, setActiveSeg] = useState<string | null>(null);

  // Micro-interaction "Le Déclic" : basculer chaque charge engagée pour voir le vrai disponible réagir en direct
  const [declicDeducted, setDeclicDeducted] = useState<Record<string, boolean>>({
    fixes: true,
    lissage: true,
    epargne: true,
  });
  const declicTotalDeducted =
    (declicDeducted.fixes ? 280 : 0) +
    (declicDeducted.lissage ? 59 : 0) +
    (declicDeducted.epargne ? 150 : 0);
  const declicTrueFree = 1240 - declicTotalDeducted;

  // Révélation fluide au défilement des sections de la vitrine
  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) return;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(".ankora-reveal"));
    if (nodes.length === 0) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    for (const n of nodes) io.observe(n);
    return () => io.disconnect();
  }, []);

  const simCalc = useMemo(() => {
    const income = Math.max(500, simIncome);
    const fixed = Math.max(0, Math.min(income, simFixed));
    const smoothed = Math.round(Math.max(0, simAnnual) / 12);
    const afterCommitted = Math.max(0, income - fixed - smoothed);
    // Logique fidèle au moteur Épargne intelligente Ankora V2 (20 % plafonné au plancher 600 €)
    const freeSavings =
      afterCommitted <= 600
        ? 0
        : Math.max(0, Math.floor(Math.min(afterCommitted * 0.2, afterCommitted - 600) / 5) * 5);
    const living = Math.max(0, afterCommitted - freeSavings);
    const perDay = Math.round(living / 30);
    const transferToSavings = smoothed + freeSavings;
    const pctFixed = Math.round((fixed / income) * 100);
    const pctSmooth = Math.round((smoothed / income) * 100);
    const pctSave = Math.round((freeSavings / income) * 100);
    const pctLiving = Math.max(0, 100 - pctFixed - pctSmooth - pctSave);
    return {
      income,
      fixed,
      smoothed,
      freeSavings,
      living,
      perDay,
      transferToSavings,
      pctFixed,
      pctSmooth,
      pctSave,
      pctLiving,
    };
  }, [simIncome, simFixed, simAnnual]);

  const segments = useMemo(
    () => [
      { id: "fixed", label: "Factures fixes", value: simCalc.fixed, color: "#94a3b8" },
      { id: "smooth", label: "Lissage annuel", value: simCalc.smoothed, color: "#14b8a6" },
      { id: "save", label: "Épargne libre", value: simCalc.freeSavings, color: "#30d158" },
      { id: "living", label: "Vie courante", value: simCalc.living, color: "#38bdf8" },
    ],
    [simCalc]
  );

  const highlightedSegment = segments.find((s) => s.id === activeSeg);

  const parseNumericInput = (raw: string, min: number, max: number): number => {
    const digits = raw.replace(/[^\d]/g, "");
    if (!digits) return min;
    const parsed = Number.parseInt(digits, 10);
    if (!Number.isFinite(parsed)) return min;
    return Math.min(max, Math.max(0, parsed));
  };

  // Vérifications en temps réel du mot de passe
  const hasEdgeSpace = password.length > 0 && password !== password.trim();
  const cleanPwd = password.trim();
  const ruleLen = cleanPwd.length >= 8;
  const ruleUpper = /[A-Z]/.test(cleanPwd);
  const ruleDigit = /[0-9]/.test(cleanPwd);
  const registerPasswordOk = ruleLen && ruleUpper && ruleDigit;

  const openAuth = (mode: "login" | "register") => {
    setAuthError(null);
    setPending2fa(null);
    setTotpCode("");
    setUseBackupCode(false);
    setAuthModal(mode);
  };

  const closeAuth = () => {
    setAuthModal(null);
    setPending2fa(null);
    setTotpCode("");
    setUseBackupCode(false);
    setAuthError(null);
  };

  const handlePasskeyLogin = async () => {
    setAuthError(null);
    setPasskeyLoading(true);
    try {
      const optRes = await fetch("/api/auth/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login_options",
          email: email.trim() || undefined,
        }),
      });
      const optJson = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optJson.options) {
        setAuthError(optJson.error || "Impossible d'ouvrir la connexion par clé d'accès.");
        return;
      }

      const assertion = await startAuthentication({ optionsJSON: optJson.options });

      const verifyRes = await fetch("/api/auth/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login_verify",
          response: assertion,
        }),
      });
      const verifyJson = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        setAuthError(verifyJson.error || "Clé d'accès refusée ou non reconnue.");
        return;
      }
      window.location.href = "/";
    } catch (err) {
      if (err instanceof Error && err.name === "NotAllowedError") {
        setAuthError("Connexion par clé d'accès annulée.");
      } else {
        setAuthError("Aucune clé d'accès trouvée sur cet appareil. Connecte-toi d'abord par e-mail ou Google.");
      }
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authModal) return;

    // Étape 2 : vérification du code 2FA (TOTP 6 chiffres ou code de secours)
    if (pending2fa) {
      const cleanCode = totpCode.trim();
      if (cleanCode.length < 6) {
        setAuthError(
          useBackupCode
            ? "Saisis un code de secours valide (ex. A7K9-M4P2)."
            : "Saisis les 6 chiffres affichés dans ton application."
        );
        return;
      }
      setAuthError(null);
      setAuthLoading(true);
      try {
        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify_2fa",
            challengeToken: pending2fa.challengeToken,
            code: cleanCode,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setAuthError(json.error || "Code de vérification invalide.");
          return;
        }
        window.location.href = "/";
      } catch {
        setAuthError("Erreur réseau. Vérifie ta connexion.");
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    if (authModal === "register" && !registerPasswordOk) {
      setAuthError("Le mot de passe doit contenir au moins 8 caractères, 1 majuscule et 1 chiffre.");
      return;
    }
    if (authModal === "register" && !acceptTerms) {
      setAuthError("Merci d'accepter les mentions légales et la politique de confidentialité pour créer ton compte.");
      return;
    }
    setAuthError(null);
    setAuthLoading(true);
    try {
      const payload =
        authModal === "register"
          ? { action: "register", email: email.trim(), display_name: displayName.trim(), password: cleanPwd }
          : { action: "login", email: email.trim(), password: cleanPwd };
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(json.error || "Impossible de se connecter.");
        return;
      }
      if (json.requires2fa && json.challengeToken) {
        setPending2fa({
          challengeToken: String(json.challengeToken),
          email: String(json.email || email.trim()),
        });
        setTotpCode("");
        setUseBackupCode(false);
        return;
      }
      window.location.href = "/";
    } catch {
      setAuthError("Erreur réseau. Vérifie ta connexion.");
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div id="bienvenue" className="ankora-ambient ankora-landing-dark relative min-h-dvh overflow-x-clip text-[#f5f5f7]">
      {/* The scroll reveal needs JavaScript: without it, everything must stay visible */}
      <noscript>
        <style>{".ankora-reveal{opacity:1;transform:none}"}</style>
      </noscript>
      {/* Halo Aurora cinématique + grille architecturale façon Apple / Linear */}
      <div
        aria-hidden="true"
        className="ankora-aurora pointer-events-none absolute inset-x-0 -top-24 h-[680px]"
      />
      <div
        aria-hidden="true"
        className="ankora-grid-bg pointer-events-none absolute inset-x-0 top-0 h-[760px]"
      />

      {/* BARRE DE NAVIGATION FLOTTANTE — Safe Area iOS respectée */}
      <header className="safe-pt sticky top-0 z-30 border-b border-white/[0.07] bg-[#07090e]/90 pb-2.5 backdrop-blur-2xl sm:pb-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <a href="#top" className="group flex items-center gap-2.5">
            <AnkoraLogoMark className="h-9 w-9 shrink-0 drop-shadow-[0_6px_14px_rgba(20,184,166,0.38)] transition duration-200 group-hover:scale-105" />
            <div>
              <span className="block text-[17.5px] font-bold leading-none tracking-tight text-white">
                Ankora
              </span>
              <span className="mt-0.5 block text-[10.5px] font-medium text-slate-400">
                Budget · Lissage · Projection
              </span>
            </div>
          </a>

          <nav
            aria-label="Navigation principale"
            className="hidden items-center gap-6 text-[13px] font-medium text-slate-300 md:flex"
          >
            <a href="#en-pratique" className="transition hover:text-white">
              Fonctionnalités
            </a>
            <a href="#simulateur" className="transition hover:text-white">
              Simulateur
            </a>
            <a href="#tarifs" className="transition hover:text-white">
              Tarifs
            </a>
            <a href="#securite" className="transition hover:text-white">
              Sécurité
            </a>
            <a href="#faq" className="transition hover:text-white">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <Link
                href="/"
                className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold"
              >
                Ouvrir mon espace <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuth("login")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2 text-[12.5px] font-semibold text-white transition hover:border-teal-400/50 hover:bg-white/[0.1] active:scale-95"
                >
                  <LogIn className="h-3.5 w-3.5 text-teal-300" />
                  Se connecter
                </button>
                <button
                  type="button"
                  onClick={() => openAuth("register")}
                  className="apple-btn-primary hidden items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold sm:inline-flex"
                >
                  Créer mon compte <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Navigation ancres mobile discrète (accessible au pouce sans surcharger l'en-tête) */}
        <nav
          aria-label="Navigation rapide mobile"
          className="no-scrollbar mx-auto mt-2.5 flex max-w-6xl items-center gap-1.5 overflow-x-auto px-4 md:hidden"
        >
          {[
            { href: "#en-pratique", label: "Fonctionnalités" },
            { href: "#simulateur", label: "Simulateur" },
            { href: "#tarifs", label: "Tarifs" },
            { href: "#securite", label: "Sécurité" },
            { href: "#faq", label: "FAQ" },
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11.5px] font-medium text-slate-300 transition hover:border-teal-400/40 hover:text-white"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>

      <main
        id="top"
        className="relative mx-auto max-w-6xl space-y-20 px-4 pb-24 pt-10 sm:space-y-24 sm:px-6 sm:pt-14"
      >
        {/* ============================================================
            SECTION 1 : HERO CINÉMATIQUE + IPHONE INTERACTIF VIVANT
           ============================================================ */}
        <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-8">
          {/* Colonne éditoriale gauche */}
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3.5 py-1.5 text-[12px] font-semibold text-teal-200 shadow-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-teal-300" />
              </span>
              Application budget francophone · Belgique, France, Luxembourg
            </div>

            <h1 className="text-[38px] font-extrabold leading-[1.03] tracking-[-0.035em] text-white sm:text-[54px] lg:text-[60px]">
              Ta banque montre le passé.{" "}
              <span className="ankora-title-gradient block sm:inline">
                Ankora révèle ce qui est déjà engagé.
              </span>
            </h1>

            <p className="max-w-xl text-[15.5px] leading-relaxed text-slate-300 sm:text-[17px]">
              Ankora est l&apos;application francophone qui soustrait à l&apos;avance tes factures
              fixes et tes grosses dépenses annuelles lissées (assurance, eau, impôts, entretien)
              pour afficher ton{" "}
              <strong className="font-semibold text-white">vrai disponible du jour</strong>, compte
              par compte — avec modules fiscaux belges en option.
            </p>

            {/* Boutons d'action */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isAuthenticated ? (
                <Link
                  href="/"
                  className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-[14.5px] font-semibold"
                >
                  Accéder à mon espace Ankora <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openAuth("register")}
                    className="apple-btn-primary ankora-cta-shine inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-[14.5px] font-semibold"
                  >
                    Créer mon espace gratuit <ArrowRight className="h-4 w-4" />
                  </button>
                  <a
                    href="#simulateur"
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-5 py-3.5 text-[14px] font-semibold text-white transition hover:border-teal-400/50 hover:bg-white/[0.09]"
                  >
                    Tester le simulateur <ArrowDown className="h-4 w-4 text-teal-300" />
                  </a>
                </>
              )}
            </div>

            {/* Bandeau de confiance ultra-propre */}
            <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-3">
              {[
                {
                  icon: Sparkles,
                  title: "Cœur 100 % gratuit",
                  sub: "Sans pub · 0 revente de données",
                  color: "text-teal-300",
                },
                {
                  icon: ShieldCheck,
                  title: "Sans connexion banque",
                  sub: "Saisie 3 s ou import CSV / PDF",
                  color: "text-emerald-300",
                },
                {
                  icon: Lock,
                  title: "Passkey, 2FA & AES-256",
                  sub: "Données hébergées en UE · RGPD",
                  color: "text-sky-300",
                },
              ].map((badge) => (
                <div
                  key={badge.title}
                  className="flex items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5"
                >
                  <badge.icon className={`h-4 w-4 shrink-0 ${badge.color}`} />
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-white">{badge.title}</p>
                    <p className="truncate text-[10.5px] text-slate-400">{badge.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Colonne droite : iPhone 16 Pro vivant */}
          <div className="lg:col-span-5">
            <LandingPhonePreview />
          </div>
        </section>

        {/* ============================================================
            BANDEAU CHIFFRES CLÉS (AUTORITÉ IMMÉDIATE)
           ============================================================ */}
        <section
          aria-label="Repères clés Ankora"
          className="ankora-reveal grid grid-cols-1 gap-3 rounded-[26px] border border-white/10 bg-[#0b0e15]/85 p-4 backdrop-blur-xl sm:grid-cols-3 sm:divide-x sm:divide-white/10 sm:p-5"
        >
          {[
            {
              value: "3 sec",
              label: "pour ajouter une dépense",
              sub: "ou 5 s par import de relevé CSV / PDF",
              accent: "text-teal-300",
            },
            {
              value: "12 mois",
              label: "projetés d'avance",
              sub: "lissage annuel + rappels J−30",
              accent: "text-sky-300",
            },
            {
              value: "0",
              label: "mot de passe bancaire",
              sub: "Passkey, 2FA, AES-256 · Données UE",
              accent: "text-emerald-300",
            },
          ].map((stat) => (
            <div key={stat.label} className="flex flex-col items-center px-3 py-1 text-center">
              <span className={`display-figure text-[30px] font-extrabold leading-none sm:text-[34px] ${stat.accent}`}>
                {stat.value}
              </span>
              <span className="mt-1.5 text-[13px] font-semibold text-white">{stat.label}</span>
              <span className="mt-0.5 text-[11.5px] text-slate-400">{stat.sub}</span>
            </div>
          ))}
        </section>

        {/* Bandeau transparence honnête (projet indépendant en lancement, sans témoignage inventé) */}
        <div className="ankora-reveal -mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-2xl border border-white/[0.08] bg-[#0c0f16]/90 px-4 py-3 text-center text-[12px] text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-semibold text-teal-200">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
            Projet indépendant conçu en Belgique
          </span>
          <span className="hidden text-slate-600 sm:inline">·</span>
          <span>Accès libre pendant tout le lancement</span>
          <span className="hidden text-slate-600 sm:inline">·</span>
          <span>
            Une remarque ? Écris-nous directement dans l&apos;app ou via le{" "}
            <Link href="/mentions-legales#contact" className="font-semibold text-teal-300 hover:underline">
              formulaire de contact
            </Link>
          </span>
        </div>

        {/* ============================================================
            SECTION 2 : LE DÉCLIC VISUEL INTERACTIF (BANQUE VS ANKORA)
           ============================================================ */}
        <section aria-label="Comparaison banque classique et Ankora" className="ankora-reveal">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Avant : App bancaire classique */}
            <div className="rounded-[26px] border border-white/10 bg-[#101218]/90 p-6">
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[11px] font-semibold text-slate-400">
                  App bancaire classique · Le 6 du mois
                </span>
                <span className="text-[11px] font-medium text-rose-400">Solde trompeur</span>
              </div>
              <div className="mt-5 flex items-baseline gap-3">
                <span className="display-figure whitespace-nowrap text-[38px] font-bold text-slate-400 line-through decoration-rose-400/70 decoration-2">
                  1{"\u00A0"}240{"\u00A0"}€
                </span>
                <span className="text-[13px] text-slate-500">affichés sur le compte</span>
              </div>
              <p className="mt-3 text-[13.5px] leading-relaxed text-slate-400">
                Tu vois un beau chiffre et tu penses être large — jusqu&apos;à ce que
                l&apos;assurance, le décompte d&apos;eau et les factures du 15 tombent la même
                semaine.
              </p>
            </div>

            {/* Après : Ankora interactif */}
            <div className="relative overflow-hidden rounded-[26px] border border-teal-400/35 bg-[linear-gradient(155deg,rgba(20,184,166,0.18)_0%,rgba(13,17,24,0.96)_60%,rgba(10,132,255,0.14)_100%)] p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/35 bg-teal-500/15 px-3 py-1 text-[11px] font-semibold text-teal-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Ankora · Au même instant
                </span>
                <span className="text-[11px] font-semibold text-emerald-300">Clarté en direct</span>
              </div>
              <div className="mt-5 flex items-baseline gap-3">
                <span className="display-figure whitespace-nowrap text-[40px] font-extrabold text-white transition-all">
                  {fmtEur(declicTrueFree)}
                </span>
                <span className="text-[13px] font-medium text-teal-200">
                  vraiment libres aujourd&apos;hui
                </span>
              </div>
              <p className="mt-2.5 text-[12.5px] text-slate-300">
                Clique sur une enveloppe ci-dessous pour voir l&apos;impact en temps réel :
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5 tabular-nums">
                {[
                  { id: "fixes", label: "Fixes à venir", amt: "−280\u00A0€" },
                  { id: "lissage", label: "Lissage annuel", amt: "−59\u00A0€" },
                  { id: "epargne", label: "Épargne protégée", amt: "−150\u00A0€" },
                ].map((pill) => {
                  const active = declicDeducted[pill.id];
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() =>
                        setDeclicDeducted((prev) => ({ ...prev, [pill.id]: !prev[pill.id] }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors active:scale-95 ${
                        active
                          ? "border-teal-400/45 bg-teal-500/20 text-teal-100"
                          : "border-white/15 bg-white/[0.04] text-slate-400 line-through"
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span className={active ? "text-teal-300" : "text-slate-500"}>{pill.amt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            SECTION 3 : BENTO ASYMÉTRIQUE INTERACTIF (6 ARTEFACTS VIVANTS)
           ============================================================ */}
        <div className="ankora-reveal">
          <LandingBentoShowcase />
        </div>

        {/* ============================================================
            SECTION 4 : SIMULATEUR VISUEL FLAGSHIP (SAISIE CLAVIER + CURSEURS)
           ============================================================ */}
        <section
          id="simulateur"
          className="ankora-reveal scroll-mt-36 md:scroll-mt-24 relative overflow-hidden rounded-[32px] border border-white/12 bg-[linear-gradient(160deg,rgba(20,184,166,0.11)_0%,rgba(14,17,24,0.97)_42%,rgba(10,132,255,0.09)_100%)] p-5 shadow-2xl sm:p-10"
        >
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-teal-300">
                Simulateur interactif · Sans compte requis
              </p>
              <h2 className="mt-1.5 text-[26px] font-bold leading-tight tracking-tight text-white sm:text-[34px]">
                Calcule ton vrai reste à vivre en 10 secondes
              </h2>
              <p className="mt-1.5 text-[14px] text-slate-300">
                Choisis un profil type ou tape directement tes chiffres au clavier pour voir
                comment Ankora répartit automatiquement ton mois sur tes 3 comptes.
              </p>
            </div>

            {/* Profils rapides belges */}
            <div className="flex flex-wrap gap-1.5">
              {SIM_PRESETS.map((preset) => {
                const isSelected =
                  simIncome === preset.income &&
                  simFixed === preset.fixed &&
                  simAnnual === preset.annual;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSimIncome(preset.income);
                      setSimFixed(preset.fixed);
                      setSimAnnual(preset.annual);
                    }}
                    className={`rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition active:scale-95 ${
                      isSelected
                        ? "bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/50"
                        : "border border-white/12 bg-white/[0.04] text-slate-300 hover:border-teal-400/40 hover:text-white"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            {/* Colonne gauche : 3 contrôles tactiles avec saisie directe au clavier + curseur + -/+ */}
            <div className="flex flex-col justify-between space-y-3.5 lg:col-span-6">
              {[
                {
                  id: "income",
                  label: "Tes rentrées mensuelles nettes",
                  hint: "Salaire, indemnités ou revenus cumulés",
                  value: simIncome,
                  step: 100,
                  min: 500,
                  max: 10000,
                  setter: setSimIncome,
                  color: "#30d158",
                },
                {
                  id: "fixed",
                  label: "Tes factures fixes du mois",
                  hint: "Loyer, crédit, énergie, télécom, assurances",
                  value: simFixed,
                  step: 50,
                  min: 0,
                  max: 8000,
                  setter: setSimFixed,
                  color: "#94a3b8",
                },
                {
                  id: "annual",
                  label: "Tes grosses factures annuelles (total / an)",
                  hint: "Assurance auto, eau, impôts, entretien… divisées par 12",
                  value: simAnnual,
                  step: 60,
                  min: 0,
                  max: 6000,
                  setter: setSimAnnual,
                  color: "#14b8a6",
                },
              ].map((ctrl) => (
                <div
                  key={ctrl.id}
                  className="rounded-[22px] border border-white/10 bg-[#0c0f15]/85 p-4 transition hover:border-white/20"
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={`sim-${ctrl.id}`}
                        className="flex items-center gap-2 text-[14px] font-semibold leading-snug text-white"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: ctrl.color }}
                        />
                        <span>{ctrl.label}</span>
                      </label>
                      <p className="mt-0.5 text-[11.5px] leading-snug text-slate-400">{ctrl.hint}</p>
                    </div>

                    {/* Contrôle - / Saisie clavier directe / + */}
                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <button
                        type="button"
                        aria-label={`Diminuer ${ctrl.label}`}
                        onClick={() => ctrl.setter((v) => Math.max(ctrl.min, v - ctrl.step))}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white transition hover:border-teal-400/60 active:scale-95"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>

                      <div className="relative flex items-center">
                        <input
                          id={`sim-${ctrl.id}`}
                          type="text"
                          inputMode="numeric"
                          aria-label={ctrl.label}
                          value={ctrl.value}
                          onChange={(e) =>
                            ctrl.setter(parseNumericInput(e.target.value, ctrl.min, ctrl.max))
                          }
                          className="w-[88px] rounded-xl border border-white/15 bg-black/50 py-1.5 pl-2.5 pr-6 text-right text-[15px] font-bold tabular-nums text-white outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-400/25"
                        />
                        <span className="pointer-events-none absolute right-2.5 text-[13px] font-semibold text-slate-400">
                          €
                        </span>
                      </div>

                      <button
                        type="button"
                        aria-label={`Augmenter ${ctrl.label}`}
                        onClick={() => ctrl.setter((v) => Math.min(ctrl.max, v + ctrl.step))}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white transition hover:border-teal-400/60 active:scale-95"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Curseur fin tactile */}
                  <div className="mt-3.5">
                    <input
                      type="range"
                      aria-label={`Ajuster ${ctrl.label}`}
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={Math.min(ctrl.max, Math.max(ctrl.min, ctrl.value))}
                      onChange={(e) => ctrl.setter(Number(e.target.value))}
                      className="ankora-range w-full"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Colonne droite : Donut lumineux + Routage 3 comptes Ankora */}
            <div className="flex flex-col justify-between rounded-[24px] border border-white/12 bg-[#0a0d13]/90 p-5 lg:col-span-6">
              <div>
                <InteractiveDonut
                  centerTop={highlightedSegment ? highlightedSegment.label : "Reste à vivre"}
                  centerBig={fmtEur(highlightedSegment ? highlightedSegment.value : simCalc.living)}
                  centerSub={
                    highlightedSegment
                      ? `${Math.round((highlightedSegment.value / simCalc.income) * 100)} % des revenus`
                      : `${fmtEur(simCalc.perDay)} / jour`
                  }
                  segments={segments}
                  activeSeg={activeSeg}
                  onHoverSeg={setActiveSeg}
                />

                {/* Barre proportionnelle lisible avec légende interactive */}
                <div className="mt-4">
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-white/10">
                    {segments.map((seg) => (
                      <div
                        key={seg.id}
                        style={{
                          width: `${(Math.max(0, seg.value) / simCalc.income) * 100}%`,
                          backgroundColor: seg.color,
                        }}
                        className="transition-all duration-500"
                      />
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px]">
                    {segments.map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onMouseEnter={() => setActiveSeg(seg.id)}
                        onMouseLeave={() => setActiveSeg(null)}
                        onClick={() => setActiveSeg((cur) => (cur === seg.id ? null : seg.id))}
                        className={`inline-flex items-center gap-1.5 transition ${
                          activeSeg === seg.id ? "text-white font-semibold" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: seg.color }}
                        />
                        {seg.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Routage 3 comptes Ankora */}
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3 tabular-nums">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <p className="text-[10.5px] font-medium text-slate-400">1. Principal (Fixes)</p>
                    <p className="mt-0.5 text-[16px] font-bold text-slate-200">
                      {fmtEur(simCalc.fixed)}
                    </p>
                    <p className="text-[10px] text-slate-500">{simCalc.pctFixed} % protégés</p>
                  </div>

                  <div className="rounded-2xl border border-teal-400/30 bg-teal-500/10 p-3">
                    <p className="text-[10.5px] font-semibold text-teal-300">2. Épargne & Lissage</p>
                    <p className="mt-0.5 text-[16px] font-bold text-white">
                      {fmtEur(simCalc.transferToSavings)}
                    </p>
                    <p className="text-[10px] text-teal-200/80">
                      {fmtEur(simCalc.smoothed)} liss. + {fmtEur(simCalc.freeSavings)} libre
                    </p>
                  </div>

                  <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-3">
                    <p className="text-[10.5px] font-semibold text-sky-300">3. Vie courante</p>
                    <p className="mt-0.5 text-[16px] font-bold text-white">
                      {fmtEur(simCalc.living)}
                    </p>
                    <p className="text-[10px] text-sky-200/80">
                      Soit {fmtEur(simCalc.perDay)}/jour libre
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-4 sm:flex-row">
                <p className="text-[11.5px] text-slate-400">
                  Plancher vie courante de <strong className="whitespace-nowrap text-white">600{"\u00A0"}€</strong> protégé
                  automatiquement.
                </p>
                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => openAuth("register")}
                    className="apple-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold"
                  >
                    Créer mon plan gratuit <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            SECTION 4B : TARIFS TRANSPARENTS (ZÉRO PRIX INVENTÉ)
           ============================================================ */}
        <section id="tarifs" className="ankora-reveal scroll-mt-36 md:scroll-mt-24 space-y-6">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-teal-300">
              Tarifs &amp; transparence
            </p>
            <h2 className="mt-2 text-[26px] font-bold leading-tight tracking-tight text-white sm:text-[34px]">
              Gratuit pendant tout le lancement, sans piège caché.
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-300">
              Aucune carte bancaire demandée à l&apos;inscription, aucune publicité et aucune
              revente de tes données.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Carte 1 : Accès Essentiel (gratuit) */}
            <div className="ankora-bento-card flex flex-col justify-between border-teal-400/35 p-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-teal-400/35 bg-teal-500/15 px-3 py-1 text-[11px] font-semibold text-teal-200">
                    Disponible maintenant
                  </span>
                  <span className="text-[11.5px] font-medium text-slate-400">
                    Sans carte bancaire
                  </span>
                </div>
                <h3 className="mt-4 text-[21px] font-bold text-white">Ankora Essentiel</h3>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="display-figure whitespace-nowrap text-[34px] font-extrabold text-white">
                    0{"\u00A0"}€
                  </span>
                  <span className="text-[13px] text-slate-400">/ mois · Accès complet au lancement</span>
                </div>
                <ul className="mt-4 space-y-2 text-[13px] text-slate-300">
                  {[
                    "Multi-comptes, vrai disponible du jour & lissage annuel",
                    "Projection 12 mois, règle 50/30/20 & objectifs d'épargne",
                    "Import de relevés bancaires CSV & PDF (analysés en RAM)",
                    "Modules belges optionnels (SPF Finances, Tax-on-web, MyMinfin)",
                    "Passkey (Face ID / empreinte), 2FA, export JSON/CSV & mode hors-ligne",
                  ].map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => openAuth("register")}
                  className="apple-btn-primary mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-[13.5px] font-semibold"
                >
                  Créer mon compte gratuit <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Carte 2 : Futures options avancées (honnête, sans prix inventé) */}
            <div className="ankora-bento-card flex flex-col justify-between p-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-slate-300">
                    Plus tard · 100 % facultatif
                  </span>
                  <span className="text-[11.5px] font-medium text-slate-400">
                    Tarif non arrêté
                  </span>
                </div>
                <h3 className="mt-4 text-[21px] font-bold text-white">Futures options avancées</h3>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-[24px] font-bold text-slate-200">À définir</span>
                  <span className="text-[13px] text-slate-400">· rien à payer aujourd&apos;hui</span>
                </div>
                <p className="mt-3 text-[13px] leading-relaxed text-slate-300">
                  Le cœur budgétaire manuel a vocation à rester gratuit. Si des options entraînant
                  un coût externe (comme une synchronisation bancaire automatique ou des exports
                  avancés) sont proposées un jour :
                </p>
                <ul className="mt-3 space-y-2 text-[13px] text-slate-300">
                  {[
                    "Elles resteront strictement facultatives (aucun prélèvement automatique)",
                    "Les tarifs définitifs seront annoncés clairement avant toute activation",
                    "Tes données restent toujours exportables en 1 clic si tu pars",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-[12px] text-slate-400">
                Financement transparent : projet indépendant sans publicité ni courtage de crédit.
              </p>
            </div>
          </div>
        </section>

        {/* ============================================================
            SECTION 5 : CONFIANCE, VIE PRIVÉE & INDÉPENDANCE
           ============================================================ */}
        <section id="securite" className="ankora-reveal scroll-mt-36 md:scroll-mt-24 space-y-6">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-teal-300">
              Sécurité &amp; Indépendance
            </p>
            <h2 className="mt-2 text-[26px] font-bold leading-tight tracking-tight text-white sm:text-[34px]">
              Ton argent reste privé. Point final.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Ban,
                title: "0 connexion bancaire · CSV / PDF",
                desc: "Saisis tes dépenses en quelques secondes ou importe tes relevés CSV ou PDF (analysés en mémoire vive, jamais stockés), sans jamais confier tes identifiants bancaires.",
                accent: "text-teal-300 bg-teal-500/12 border-teal-400/25",
              },
              {
                icon: Fingerprint,
                title: "Passkey, 2FA & AES-256",
                desc: "Connexion sans mot de passe (Face ID, empreinte, Windows Hello), double authentification 2FA et IBAN chiffrés en AES-256 (saisie d'IBAN 100 % facultative, uniquement pour faciliter tes virements entre comptes).",
                accent: "text-emerald-300 bg-emerald-500/12 border-emerald-400/25",
              },
              {
                icon: Globe,
                title: "Données hébergées en UE · RGPD",
                desc: "Base PostgreSQL hébergée en Union européenne (interface web sur Vercel Edge). Export complet en 1 clic ou suppression définitive quand tu veux.",
                accent: "text-sky-300 bg-sky-500/12 border-sky-400/25",
              },
              {
                icon: Wallet,
                title: "Cœur 100 % gratuit",
                desc: "Le cœur d'Ankora est 100 % gratuit, sans pub et sans revente de données. Projet indépendant, sans crédit ni conseil financier déguisé.",
                accent: "text-amber-300 bg-amber-500/12 border-amber-400/25",
              },
            ].map((item) => (
              <div key={item.title} className="ankora-bento-card p-5">
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl border ${item.accent}`}
                >
                  <item.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-[16px] font-bold text-white">{item.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ============================================================
            SECTION 6 : FAQ ACCORDÉON (SYNCHRONISÉE AVEC JSON-LD SEO)
           ============================================================ */}
        <section id="faq" className="ankora-reveal scroll-mt-36 md:scroll-mt-24 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-teal-300">
              Questions fréquentes
            </p>
            <h2 className="mt-2 text-[26px] font-bold leading-tight tracking-tight text-white sm:text-[32px]">
              Des réponses directes, sans petits caractères.
            </h2>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-slate-400">
              Tout ce qu&apos;il faut savoir avant d&apos;ouvrir ton espace personnel Ankora.
            </p>
          </div>

          <div className="space-y-2.5 lg:col-span-8">
            {LANDING_FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className={`overflow-hidden rounded-[20px] border transition ${
                    isOpen
                      ? "border-teal-400/35 bg-[#121620]"
                      : "border-white/10 bg-[#0e1118]/80 hover:border-white/20"
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-answer-${idx}`}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-[15px] font-semibold text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-teal-300" : ""
                      }`}
                    />
                  </button>
                  {/* Always in the page, so that search and AI engines can read closed answers too */}
                  <div
                    id={`faq-answer-${idx}`}
                    hidden={!isOpen}
                    className="border-t border-white/8 px-5 py-4 text-[13.5px] leading-relaxed text-slate-300"
                  >
                    {item.a}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ============================================================
            SECTION 7 : CTA FINAL CINÉMATIQUE
           ============================================================ */}
        <section className="ankora-reveal relative overflow-hidden rounded-[32px] border border-teal-400/30 bg-[linear-gradient(145deg,rgba(20,184,166,0.2)_0%,rgba(12,16,24,0.96)_52%,rgba(10,132,255,0.16)_100%)] p-8 text-center shadow-2xl sm:p-14">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1 text-[11.5px] font-semibold text-teal-200">
            <Smartphone className="h-3.5 w-3.5" /> Installable sur iPhone, Android & ordinateur · Rappels d&apos;échéances
          </div>
          <h2 className="mx-auto mt-4 max-w-2xl text-[28px] font-extrabold leading-tight tracking-tight text-white sm:text-[42px]">
            Reprends le contrôle sur ce qui est{" "}
            <span className="ankora-title-gradient">déjà engagé.</span>
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-[14.5px] leading-relaxed text-slate-300">
            Ouvre ton espace privé en 30 secondes. Le cœur d&apos;Ankora est 100 % gratuit, sans pub
            et sans revente de données — avec des rappels dans l&apos;application avant tes grosses
            échéances et mode hors-ligne intégré.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {isAuthenticated ? (
              <Link
                href="/"
                className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-[14.5px] font-semibold"
              >
                <Smartphone className="h-4 w-4" /> Retourner dans mon espace
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuth("register")}
                  className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-[14.5px] font-semibold"
                >
                  <UserPlus className="h-4 w-4" /> Créer mon compte gratuit
                </button>
                <button
                  type="button"
                  onClick={() => openAuth("login")}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-6 py-3.5 text-[14px] font-semibold text-white transition hover:border-teal-400/50 hover:bg-white/[0.1]"
                >
                  <LogIn className="h-4 w-4 text-teal-300" /> Se connecter
                </button>
              </>
            )}
          </div>
        </section>
      </main>

      {/* PIED DE PAGE LÉGAL + MAILLAGE GUIDES SEO */}
      <footer className="border-t border-white/[0.08] bg-[#07090e]/95 py-8">
        <div className="mx-auto max-w-6xl space-y-5 px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-b border-white/[0.06] pb-4 text-[12px] text-slate-300 sm:justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-300">
              Guides pratiques
            </span>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5">
              <Link href="/vrai-disponible-budget" className="transition hover:text-white">
                Vrai disponible
              </Link>
              <Link href="/lissage-factures-annuelles" className="transition hover:text-white">
                Lissage annuel
              </Link>
              <Link href="/simulateur-reste-a-vivre" className="transition hover:text-white">
                Simulateur 50/30/20
              </Link>
              <Link href="/budget-spf-finances-tax-on-web" className="transition hover:text-white">
                SPF Finances &amp; Tax-on-web
              </Link>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-4 text-[12px] text-slate-400 sm:flex-row">
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
              <AnkoraLogoMark className="h-6 w-6 shrink-0" />
              <span>Ankora · Gestion budgétaire personnelle (UE) · 2026</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              <a href="#tarifs" className="transition hover:text-white">
                Tarifs
              </a>
              <Link href="/confidentialite" className="transition hover:text-white">
                Confidentialité &amp; RGPD
              </Link>
              <Link href="/cookies" className="transition hover:text-white">
                Politique de cookies
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("ankora:open-cookie-banner"))}
                className="transition hover:text-white"
              >
                Préférences cookies
              </button>
              <Link href="/mentions-legales" className="transition hover:text-white">
                Mentions légales
              </Link>
              <Link
                href="/mentions-legales#contact"
                className="font-semibold text-teal-300 transition hover:text-white hover:underline"
              >
                Contact
              </Link>
              <a href="#faq" className="transition hover:text-white">
                FAQ
              </a>
            </div>
          </div>
          <p className="border-t border-white/[0.06] pt-4 text-center text-[11px] leading-relaxed text-slate-400 sm:text-left">
            Ankora est un outil personnel d&apos;organisation budgétaire fourni à titre purement
            indicatif (aucun conseil financier, bancaire ou fiscal). Vérifie toujours tes soldes
            réels auprès de ta banque et tes plafonds officiels avant toute décision ou déclaration.
          </p>
        </div>
      </footer>

      {/* MODALE CONNEXION / INSCRIPTION — calée sur visualViewport (toujours au-dessus du clavier iOS) */}
      {authModal && (
        <div
          style={
            vvBox
              ? { top: `${vvBox.top}px`, height: `${vvBox.height}px` }
              : undefined
          }
          className="fixed inset-x-0 top-0 z-[60] flex h-dvh items-start justify-center overflow-y-auto bg-black/80 px-3 pb-6 pt-4 backdrop-blur-md sm:inset-0 sm:h-auto sm:items-center sm:p-4"
          onClick={closeAuth}
        >
          <div
            ref={authPanelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ankora-auth-modal-title"
            className="apple-sheet animate-sheet my-auto w-full max-w-md outline-none rounded-[26px] p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {pending2fa ? (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--green-soft)] text-[var(--green)]">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                ) : (
                  <AnkoraLogoMark className="h-9 w-9 shrink-0 drop-shadow-[0_6px_14px_rgba(20,184,166,0.35)]" />
                )}
                <div>
                  <h3 id="ankora-auth-modal-title" className="text-[18px] font-bold tracking-tight">
                    {pending2fa
                      ? "Vérification en 2 étapes"
                      : authModal === "login"
                        ? "Connexion à Ankora"
                        : "Créer mon espace privé"}
                  </h3>
                  <p className="text-[11.5px] text-[var(--text-secondary)]">
                    {pending2fa
                      ? pending2fa.email
                      : authModal === "login"
                        ? "Accède à tes comptes et opérations isolés"
                        : "Espace 100 % vierge et privé · 0 carte requise"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAuth}
                aria-label="Fermer"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {pending2fa ? (
              <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="ankora-login-2fa-code"
                    className="block text-[12.5px] font-semibold text-[var(--text-secondary)]"
                  >
                    {useBackupCode
                      ? "Code de secours à usage unique"
                      : "Code à 6 chiffres (Dashlane, Authenticator, Apple…)"}
                  </label>
                  <input
                    ref={otpInputRef}
                    id="ankora-login-2fa-code"
                    name="totp_code"
                    type="text"
                    inputMode={useBackupCode ? "text" : "numeric"}
                    autoComplete="one-time-code"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    aria-required="true"
                    aria-invalid={Boolean(authError)}
                    aria-describedby={authError ? "ankora-auth-2fa-error" : undefined}
                    value={totpCode}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTotpCode(
                        useBackupCode
                          ? val.toUpperCase().slice(0, 12)
                          : val.replace(/[^\d\s]/g, "").slice(0, 7)
                      );
                    }}
                    placeholder={useBackupCode ? "A7K9-M4P2" : "000 000"}
                    className="apple-input w-full px-3.5 py-3 text-center font-mono text-[22px] font-bold tracking-[0.28em] tabular-nums"
                  />
                </div>

                <div className="flex items-center justify-between text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setPending2fa(null);
                      setTotpCode("");
                      setAuthError(null);
                    }}
                    className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Retour
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUseBackupCode((v) => !v);
                      setTotpCode("");
                      setAuthError(null);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-teal-300 hover:underline"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    {useBackupCode ? "Utiliser le code à 6 chiffres" : "Utiliser un code de secours"}
                  </button>
                </div>

                {authError && (
                  <p
                    id="ankora-auth-2fa-error"
                    role="alert"
                    className="rounded-[12px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--red)]"
                  >
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authLoading || totpCode.trim().length < 6}
                  className="apple-btn-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[15px] py-3 text-[14px] font-semibold disabled:opacity-50"
                >
                  {authLoading ? "Vérification..." : "Vérifier et ouvrir Ankora"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <>
                <div className="apple-segmented mt-3 grid grid-cols-2 text-[12.5px] font-semibold sm:mt-4">
                  <button
                    type="button"
                    onClick={() => openAuth("login")}
                    className={`rounded-[12px] py-2 transition ${
                      authModal === "login" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                    }`}
                  >
                    Se connecter
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuth("register")}
                    className={`rounded-[12px] py-2 transition ${
                      authModal === "register"
                        ? "apple-segmented-active"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    Créer un compte
                  </button>
                </div>

                {(googleEnabled || (authModal === "login" && passkeySupported)) && (
                  <div className="mt-3 space-y-2 sm:mt-4">
                    {googleEnabled && (
                      <a
                        href="/api/auth/google"
                        onClick={() => {
                          setAuthError(null);
                          setGoogleRedirecting(true);
                        }}
                        aria-disabled={googleRedirecting}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-[14px] border border-white/15 bg-white/[0.06] px-4 py-2.5 text-[13.5px] font-semibold text-white transition-[transform,background-color,border-color] hover:border-white/25 hover:bg-white/[0.11] active:scale-[0.985]"
                      >
                        <GoogleLogoGlyph />
                        <span>
                          {googleRedirecting
                            ? "Redirection vers Google..."
                            : authModal === "register"
                              ? "Créer mon compte avec Google"
                              : "Continuer avec Google"}
                        </span>
                      </a>
                    )}
                    {authModal === "login" && passkeySupported && (
                      <button
                        type="button"
                        disabled={passkeyLoading}
                        onClick={handlePasskeyLogin}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] border border-teal-400/25 bg-teal-500/10 px-4 py-2.5 text-[13.5px] font-semibold text-teal-200 transition-[transform,background-color,border-color] hover:border-teal-400/45 hover:bg-teal-500/15 active:scale-[0.985] disabled:opacity-50"
                      >
                        <Fingerprint className="h-[18px] w-[18px] text-teal-300" aria-hidden="true" />
                        <span>
                          {passkeyLoading
                            ? "Vérification biométrique..."
                            : "Se connecter avec une clé d'accès"}
                        </span>
                      </button>
                    )}
                    <div className="flex items-center gap-3 pt-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                      <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                      <span>ou par e-mail</span>
                      <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                    </div>
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="mt-3 space-y-2.5 sm:mt-3.5 sm:space-y-3.5">
                  {authModal === "register" && (
                    <div className="space-y-1">
                      <label
                        htmlFor="ankora-auth-displayname"
                        className="text-[12px] font-semibold text-[var(--text-secondary)]"
                      >
                        Prénom ou nom d&apos;affichage
                      </label>
                      <input
                        id="ankora-auth-displayname"
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Ex. Marie, Lucas..."
                        className="apple-input w-full px-3.5 py-2.5 text-[16px] sm:text-[14px]"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label
                      htmlFor="ankora-auth-email"
                      className="text-[12px] font-semibold text-[var(--text-secondary)]"
                    >
                      Adresse e-mail
                    </label>
                    <input
                      id="ankora-auth-email"
                      name="email"
                      type="email"
                      required
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoComplete={authModal === "login" ? "username" : "email"}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="toi@exemple.be"
                      className="apple-input w-full px-3.5 py-2.5 text-[16px] sm:text-[14px]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="ankora-auth-password"
                      className="text-[12px] font-semibold text-[var(--text-secondary)]"
                    >
                      Mot de passe
                    </label>
                    <div className="relative">
                      <input
                        id="ankora-auth-password"
                        name="password"
                        type={showPwd ? "text" : "password"}
                        required
                        minLength={authModal === "register" ? 8 : 1}
                        autoComplete={authModal === "login" ? "current-password" : "new-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          authModal === "register"
                            ? "Min. 8 car., 1 majuscule, 1 chiffre"
                            : "Ton mot de passe"
                        }
                        className="apple-input w-full px-3.5 py-2.5 pr-10 text-[16px] sm:text-[14px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        aria-label="Afficher ou masquer le mot de passe"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>

                    {/* Alerte espace accidentel (copier-coller) */}
                    {hasEdgeSpace && (
                      <p className="flex items-center gap-1.5 rounded-[10px] border border-[var(--gold)]/30 bg-[var(--gold-soft)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--gold)]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        Espace détecté au début ou à la fin — il sera ignoré automatiquement.
                      </p>
                    )}

                    {/* Règles de sécurité en temps réel lors de l'inscription */}
                    {authModal === "register" && (
                      <div className="space-y-2.5 pt-0.5">
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                          {[
                            { ok: ruleLen, label: "8+ caractères" },
                            { ok: ruleUpper, label: "1 majuscule" },
                            { ok: ruleDigit, label: "1 chiffre" },
                          ].map((r) => (
                            <span
                              key={r.label}
                              className={`inline-flex items-center gap-1 font-medium transition ${
                                r.ok ? "text-[var(--green)]" : "text-[var(--text-muted)]"
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {r.label}
                            </span>
                          ))}
                        </div>

                        <label className="flex cursor-pointer items-start gap-2 rounded-[12px] border border-white/10 bg-white/[0.03] px-3 py-2 text-[11.5px] leading-snug text-slate-300">
                          <input
                            type="checkbox"
                            checked={acceptTerms}
                            onChange={(e) => setAcceptTerms(e.target.checked)}
                            required
                            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-teal-500"
                          />
                          <span>
                            J&apos;accepte les{" "}
                            <Link
                              href="/mentions-legales"
                              target="_blank"
                              className="font-semibold text-teal-300 underline-offset-2 hover:underline"
                            >
                              Mentions légales
                            </Link>{" "}
                            et la{" "}
                            <Link
                              href="/confidentialite"
                              target="_blank"
                              className="font-semibold text-teal-300 underline-offset-2 hover:underline"
                            >
                              Politique de confidentialité (RGPD)
                            </Link>
                            .
                          </span>
                        </label>

                        <p className="text-[11px] leading-snug text-slate-400">
                          Accès immédiat dès la validation — aucun e-mail de confirmation requis
                          pour le moment.
                        </p>
                      </div>
                    )}
                  </div>

                  {authError && (
                    <p
                      role="alert"
                      className="rounded-[12px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--red)]"
                    >
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={
                      authLoading ||
                      (authModal === "register" && (!registerPasswordOk || !acceptTerms))
                    }
                    className="apple-btn-primary flex w-full items-center justify-center gap-2 rounded-[15px] py-3 text-[14px] font-semibold disabled:opacity-50"
                  >
                    {authLoading
                      ? "Connexion en cours..."
                      : authModal === "login"
                        ? "Ouvrir mon espace Ankora"
                        : "Créer mon espace privé"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </>
            )}

            <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--text-muted)]">
              <Lock className="h-3 w-3 text-teal-400" />
              <span>
                Connexion chiffrée · Données privées ·{" "}
                <Link href="/confidentialite" className="underline hover:text-white">
                  RGPD
                </Link>
              </span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
