"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { startAuthentication } from "@simplewebauthn/browser";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  X,
  AlertTriangle,
} from "lucide-react";
import { keepFocusInside } from "@/lib/focus-trap";
import { AnkoraLogoMark } from "./AnkoraLogo";
import { LandingBenefits } from "./landing/LandingBenefits";
import { LandingFaq } from "./landing/LandingFaq";
import { LandingFooter } from "./landing/LandingFooter";
import { LandingGuides } from "./landing/LandingGuides";
import { LandingHeader } from "./landing/LandingHeader";
import { LandingHero } from "./landing/LandingHero";
import { LandingSimulator } from "./landing/LandingSimulator";
import { LandingSteps } from "./landing/LandingSteps";
import { LandingTrust } from "./landing/LandingTrust";
import { LandingYearlyBill } from "./landing/LandingYearlyBill";
import { useReveal } from "./landing/motion";
import "./landing/landing.css";
import { SignUpButton } from "./landing/SignUpButton";
import { HEADING, SECTION } from "./landing/styles";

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

  const mainRef = useRef<HTMLElement>(null);
  useReveal(mainRef);

  const signUpButton = (
    <SignUpButton isAuthenticated={isAuthenticated} onSignUp={() => openAuth("register")} />
  );

  return (
    <div id="bienvenue" className="ankora-landing-dark relative min-h-dvh overflow-x-clip text-[#f5f5f7]">
      <div className="landing-sea" data-decor aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <LandingHeader isAuthenticated={isAuthenticated} onLogin={() => openAuth("login")} />
      <main id="top" ref={mainRef}>
        <LandingHero action={signUpButton} />
        <LandingSteps />
        <LandingYearlyBill />
        <LandingBenefits />
        <LandingSimulator />
        <LandingTrust />
        <LandingFaq />
        <LandingGuides />
        <section className={`${SECTION} flex flex-col items-center gap-[22px] text-center`}>
          <h2 className={HEADING}>Sache ce qu&apos;il te reste avant de dépenser</h2>
          {signUpButton}
        </section>
      </main>
      <LandingFooter />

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
