"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Anchor,
  ArrowRight,
  ShieldCheck,
  Wallet,
  CalendarRange,
  Landmark,
  BellRing,
  Sparkles,
  Lock,
  Smartphone,
  CheckCircle2,
  SlidersHorizontal,
  ChevronDown,
  LogIn,
  UserPlus,
  X,
  Eye,
  EyeOff,
} from "lucide-react";

interface LandingAndAuthProps {
  isAuthenticated?: boolean;
  defaultOpenAuth?: "login" | "register" | null;
}

const SIM_SCENARIOS = [
  {
    id: "gsm",
    label: "Renégocier mon GSM / Internet",
    current: 82,
    floor: 49,
    defaultTarget: 55,
  },
  {
    id: "elec",
    label: "Optimiser mon contrat d'énergie",
    current: 115,
    floor: 75,
    defaultTarget: 85,
  },
  {
    id: "abos",
    label: "Alléger mes abonnements",
    current: 64,
    floor: 24,
    defaultTarget: 34,
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "Combien ça coûte ?",
    a: "Rien. Ankora est gratuit, sans publicité et sans revente de données. Toutes les fonctionnalités (multi-comptes, lissage, SPF & Tax-on-web, enveloppes) sont accessibles sans plan caché.",
  },
  {
    q: "Pourquoi une deuxième app alors que j'ai déjà celle de ma banque ?",
    a: "L'app de ta banque montre ce qui s'est déjà passé. Elle ne te dit pas que l'assurance du 15, la taxe annuelle ou ton plan SPF sont déjà promis. Ankora calcule ton vrai disponible réel aujourd'hui, compte par compte.",
  },
  {
    q: "Dois-je connecter mes identifiants bancaires ?",
    a: "Jamais. Ankora ne se connecte pas à ta banque et ne demande aucun mot de passe bancaire. Tu gardes le contrôle total : saisie rapide en 3 secondes ou import CSV/relevé quand tu le décides.",
  },
  {
    q: "Ankora fournit-il des conseils financiers ou de placement ?",
    a: "Non. Ankora est un outil personnel d'organisation et de clarté budgétaire : on sépare tes comptes, on lisse tes grosses factures et on projette tes mois à venir. Tu restes seul décisionnaire.",
  },
  {
    q: "Où sont stockées mes données et qui y a accès ?",
    a: "Tes données sont hébergées en Union européenne, tes IBAN sont chiffrés en AES-256-GCM au repos, et chaque compte est isolé de manière étanche : personne d'autre ne peut voir ni modifier tes lignes.",
  },
];

function fmtEur(n: number): string {
  return new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);
}

export function LandingAndAuth({
  isAuthenticated = false,
  defaultOpenAuth = null,
}: LandingAndAuthProps) {
  const [authModal, setAuthModal] = useState<"login" | "register" | null>(defaultOpenAuth);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Mini simulateur "Et si tu changeais une seule chose ?"
  const [scenarioId, setScenarioId] = useState<(typeof SIM_SCENARIOS)[number]["id"]>("gsm");
  const activeScenario = SIM_SCENARIOS.find((s) => s.id === scenarioId) ?? SIM_SCENARIOS[0];
  const [targetPrice, setTargetPrice] = useState<number>(activeScenario.defaultTarget);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const monthlySaving = Math.max(0, activeScenario.current - targetPrice);
  const yearlySaving = monthlySaving * 12;

  const handleSelectScenario = (id: (typeof SIM_SCENARIOS)[number]["id"]) => {
    const next = SIM_SCENARIOS.find((s) => s.id === id) ?? SIM_SCENARIOS[0];
    setScenarioId(id);
    setTargetPrice(next.defaultTarget);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authModal) return;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const payload =
        authModal === "register"
          ? { action: "register", email, display_name: displayName, password }
          : { action: "login", email, password };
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
      window.location.href = "/";
    } catch {
      setAuthError("Erreur réseau. Vérifiez votre connexion.");
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="ankora-ambient min-h-dvh text-[var(--text-primary)]">
      {/* Barre de navigation publique épurée — Safe Area iOS respectée */}
      <header className="safe-pt sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/85 pb-3 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="apple-btn-primary flex h-9 w-9 items-center justify-center rounded-[12px]">
              <Anchor className="h-4.5 w-4.5" />
            </span>
            <div>
              <span className="block text-[17px] font-bold leading-none tracking-tight">
                Ankora
              </span>
              <span className="text-[10.5px] font-medium text-[var(--text-muted)]">
                Budget · Lissage · Impôts
              </span>
            </div>
          </a>

          <nav className="hidden items-center gap-5 text-[13px] font-medium text-[var(--text-secondary)] md:flex">
            <a href="#principes" className="transition hover:text-[var(--text-primary)]">
              Produit
            </a>
            <a href="#simulateur" className="transition hover:text-[var(--text-primary)]">
              Simulateur
            </a>
            <a href="#faq" className="transition hover:text-[var(--text-primary)]">
              Questions
            </a>
            <Link href="/confidentialite" className="transition hover:text-[var(--text-primary)]">
              Sécurité & RGPD
            </Link>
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
                  onClick={() => {
                    setAuthError(null);
                    setAuthModal("login");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-95"
                >
                  <LogIn className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
                  Se connecter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthModal("register");
                  }}
                  className="apple-btn-primary hidden items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold sm:inline-flex"
                >
                  Créer mon compte <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-5xl space-y-14 px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
        {/* HERO — Le relevé, corrigé (ADN Ankora adapté V2 Apple Liquid Glass) */}
        <section className="apple-hero relative overflow-hidden p-6 sm:p-10">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3 py-1 text-[11.5px] font-semibold text-[var(--brand-strong)]">
                <Sparkles className="h-3.5 w-3.5" />
                Le relevé bancaire, corrigé · Pensé pour la Belgique
              </div>

              <h1 className="text-[30px] font-bold leading-[1.1] tracking-tight sm:text-[42px]">
                Ta banque te montre ce qui s&apos;est passé.{" "}
                <span className="display-figure-gradient">
                  Ankora te montre ce qui est déjà engagé.
                </span>
              </h1>

              <p className="text-[14.5px] leading-relaxed text-[var(--text-secondary)] sm:text-[15.5px]">
                « Déjà engagé », c&apos;est l&apos;argent encore sur ton compte, mais déjà promis :
                les factures qui tombent le 15, tes provisions annuelles lissées, ton plan SPF
                Finances. Ankora les compte d&apos;avance pour te donner ton{" "}
                <strong className="text-[var(--text-primary)]">vrai disponible du jour</strong>.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {isAuthenticated ? (
                  <Link
                    href="/"
                    className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold"
                  >
                    Accéder à mon budget <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setAuthModal("register");
                      }}
                      className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold"
                    >
                      Créer mon compte gratuit <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setAuthModal("login");
                      }}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-5 py-3 text-[13.5px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
                    >
                      J&apos;ai déjà un compte
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 text-[12px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[var(--green)]" /> Hébergé en UE · IBAN AES-256
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-strong)]" /> Sans connexion
                  bancaire forcée
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--green)]" /> Gratuit · 0 pub
                </span>
              </div>
            </div>

            {/* Carte aperçu concret : Le vrai disponible du jour (style Ankora V2) */}
            <div className="lg:col-span-5">
              <div className="rounded-[24px] border border-[var(--border-strong)] bg-[var(--bg-card-solid)]/90 p-5 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--brand-strong)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--green)]" />
                    Aperçu Ankora V2
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">Exemple illustratif</span>
                </div>

                <div className="mt-4 space-y-2.5 text-[13px] tabular-nums">
                  <div className="flex items-center justify-between rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5">
                    <span className="text-[var(--text-secondary)]">Solde lu à la banque</span>
                    <strong className="text-[15px] text-[var(--text-primary)]">1 240,00 €</strong>
                  </div>
                  <div className="flex items-center justify-between px-2 text-[12.5px] text-[var(--text-secondary)]">
                    <span>Factures fixes restantes (le 15)</span>
                    <span className="font-semibold text-[var(--red)]">− 280,00 €</span>
                  </div>
                  <div className="flex items-center justify-between px-2 text-[12.5px] text-[var(--text-secondary)]">
                    <span>Provisions lissées (taxes, eau, auto)</span>
                    <span className="font-semibold text-[var(--gold)]">− 59,00 €</span>
                  </div>
                  <div className="flex items-center justify-between px-2 text-[12.5px] text-[var(--text-secondary)]">
                    <span>Épargne libre & projets</span>
                    <span className="font-semibold text-[var(--green)]">− 150,00 €</span>
                  </div>
                </div>

                <div className="mt-4 rounded-[18px] border border-[var(--brand)]/35 bg-[var(--brand-soft)]/50 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
                    Encore vraiment disponible aujourd&apos;hui
                  </p>
                  <p className="display-figure mt-1 text-[34px] font-bold leading-none text-[var(--text-primary)]">
                    751,00 €
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-[var(--text-secondary)]">
                    Isolé compte par compte, sans mauvaise surprise le mois suivant.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3 PRINCIPES + 4 PILIERS V2 */}
        <section id="principes" className="space-y-5">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
              Une façon honnête de parler d&apos;argent
            </p>
            <h2 className="mt-1 text-[24px] font-bold tracking-tight sm:text-[30px]">
              Tout ton budget belge au même endroit, sans charge mentale.
            </h2>
            <p className="mt-2 text-[14px] text-[var(--text-secondary)]">
              Ankora ne vend ni carte ni placement. On sépare tes comptes, on lisse tes factures
              annuelles et on clarifie tes choix. Toi seul décides.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              {
                icon: Wallet,
                title: "Disponible réel par compte",
                desc: "Compte principal, épargne, carte vie courante (Revolut…) : vois en un coup d'œil ce qui est vraiment libre aujourd'hui après tes factures encore à passer.",
              },
              {
                icon: CalendarRange,
                title: "Lissage & rapatriements intelligents",
                desc: "Taxes communales, S.W.D.E, taxe voiture, assurances : chaque grosse facture est divisée par mois et rappelée 30 jours avant pour rapatrier le montant prêt.",
              },
              {
                icon: Landmark,
                title: "Engagements SPF Finances & Tax-on-web",
                desc: "Suis tes plans d'apurement modulables (renégociables) et regroupe tes dépenses déductibles belges (pension alimentaire, épargne-pension, titres-services, dons).",
              },
              {
                icon: BellRing,
                title: "Enveloppes, vélocité & projets d'épargne",
                desc: "Fixe des plafonds souples sur tes dépenses courantes, suis ta courbe du mois, découpe ton épargne libre en projets datés et reçois tes alertes sur iPhone (PWA).",
              },
            ].map((feat) => (
              <div key={feat.title} className="apple-card p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                  <feat.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3.5 text-[16px] font-semibold">{feat.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                  {feat.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* MINI SIMULATEUR INTERACTIF "Et si tu changeais une seule chose ?" */}
        <section id="simulateur" className="apple-card p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-strong)]">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Simulateur instantané · sans compte requis
              </div>
              <h2 className="mt-3 text-[22px] font-bold tracking-tight sm:text-[26px]">
                Et si tu changeais une seule chose ?
              </h2>
              <p className="mt-1.5 text-[13.5px] text-[var(--text-secondary)]">
                Glisse le curseur pour voir combien une seule facture renégociée te rapporte sur 12
                mois.
              </p>
            </div>
            <div className="rounded-[18px] border border-[var(--green)]/30 bg-[var(--green-soft)] px-4 py-3 text-right tabular-nums">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--green)]">
                Gain sur 12 mois
              </p>
              <p className="display-figure text-[28px] font-bold leading-tight text-[var(--green)]">
                +{fmtEur(yearlySaving)}
              </p>
              <p className="text-[11.5px] text-[var(--text-secondary)]">
                soit +{fmtEur(monthlySaving)} / mois
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {SIM_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleSelectScenario(sc.id)}
                className={`rounded-full px-3.5 py-2 text-[12.5px] font-semibold transition ${
                  scenarioId === sc.id
                    ? "apple-btn-primary"
                    : "border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>

          <div className="mt-5 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 p-4">
            <div className="flex items-center justify-between text-[13px] tabular-nums">
              <span className="text-[var(--text-secondary)]">
                Aujourd&apos;hui :{" "}
                <strong className="text-[var(--text-primary)]">{fmtEur(activeScenario.current)}/mois</strong>
              </span>
              <span className="font-semibold text-[var(--brand-strong)]">
                Nouveau prix : {fmtEur(targetPrice)}/mois
              </span>
            </div>
            <input
              type="range"
              min={activeScenario.floor}
              max={activeScenario.current}
              step={1}
              value={targetPrice}
              onChange={(e) => setTargetPrice(Number(e.target.value))}
              aria-label="Nouveau montant mensuel"
              className="mt-3 h-2 w-full cursor-pointer accent-teal-400"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
              <span>{fmtEur(activeScenario.floor)} au mieux</span>
              <span>{fmtEur(activeScenario.current)} aujourd&apos;hui</span>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="space-y-4">
          <h2 className="text-[22px] font-bold tracking-tight sm:text-[26px]">
            Questions fréquentes
          </h2>
          <div className="space-y-2.5">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="apple-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-[14.5px] font-semibold"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[var(--border-subtle)] px-5 py-3.5 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* CTA FINAL */}
        <section className="apple-hero p-6 text-center sm:p-10">
          <h2 className="text-[24px] font-bold tracking-tight sm:text-[32px]">
            Commence par ce qui est <span className="display-figure-gradient">déjà engagé.</span>
          </h2>
          <p className="mx-auto mt-2.5 max-w-xl text-[14px] text-[var(--text-secondary)]">
            Gratuit, privé, chiffré et installable sur ton iPhone ou ton ordinateur. Export RGPD en
            un clic à tout moment.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {isAuthenticated ? (
              <Link
                href="/"
                className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold"
              >
                <Smartphone className="h-4 w-4" /> Retourner dans mon espace
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthModal("register");
                  }}
                  className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold"
                >
                  <UserPlus className="h-4 w-4" /> Créer mon compte
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthModal("login");
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-5 py-3 text-[13.5px] font-semibold text-[var(--text-primary)]"
                >
                  <LogIn className="h-4 w-4 text-[var(--brand-strong)]" /> Se connecter
                </button>
              </>
            )}
          </div>
        </section>
      </main>

      {/* Pied de page légal */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 py-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 text-[12px] text-[var(--text-muted)] sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <Anchor className="h-4 w-4 text-[var(--brand-strong)]" />
            <span>Ankora · Gestion budgétaire personnelle (Belgique / UE) · 2026</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/confidentialite" className="hover:text-[var(--text-primary)]">
              Confidentialité & RGPD
            </Link>
            <Link href="/cookies" className="hover:text-[var(--text-primary)]">
              Politique de cookies
            </Link>
            <a href="#faq" className="hover:text-[var(--text-primary)]">
              Questions fréquentes
            </a>
          </div>
        </div>
      </footer>

      {/* MODALE CONNEXION / INSCRIPTION — Apple Liquid Glass */}
      {authModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-md sm:items-center"
          onClick={() => setAuthModal(null)}
        >
          <div
            className="apple-sheet animate-sheet w-full max-w-md rounded-[28px] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="apple-btn-primary flex h-9 w-9 items-center justify-center rounded-[12px]">
                  <Anchor className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h3 className="text-[18px] font-bold tracking-tight">
                    {authModal === "login" ? "Connexion à Ankora" : "Créer mon espace privé"}
                  </h3>
                  <p className="text-[11.5px] text-[var(--text-secondary)]">
                    {authModal === "login"
                      ? "Accédez à vos comptes et opérations isolés"
                      : "Espace 100 % vierge et privé · 0 carte requise"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuthModal(null)}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="apple-segmented mt-4 grid grid-cols-2 text-[12.5px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setAuthModal("login");
                }}
                className={`rounded-[12px] py-2 transition ${
                  authModal === "login" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                }`}
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setAuthModal("register");
                }}
                className={`rounded-[12px] py-2 transition ${
                  authModal === "register"
                    ? "apple-segmented-active"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                Créer un compte
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3.5">
              {authModal === "register" && (
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                    Prénom ou nom d&apos;affichage
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ex. Marie, Lucas..."
                    className="apple-input w-full px-3.5 py-2.5 text-[14px]"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Adresse e-mail
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.be"
                  className="apple-input w-full px-3.5 py-2.5 text-[14px]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Mot de passe {authModal === "register" && "(8 caractères min.)"}
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? "text" : "password"}
                    required
                    minLength={authModal === "register" ? 8 : 1}
                    autoComplete={authModal === "login" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="apple-input w-full px-3.5 py-2.5 pr-10 text-[14px]"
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
              </div>

              {authError && (
                <p className="rounded-[12px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--red)]">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="apple-btn-primary flex w-full items-center justify-center gap-2 rounded-[15px] py-3 text-[14px] font-semibold disabled:opacity-60"
              >
                {authLoading
                  ? "Connexion en cours..."
                  : authModal === "login"
                    ? "Ouvrir mon espace Ankora"
                    : "Créer mon espace privé"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <p className="mt-4 text-center text-[11px] text-[var(--text-muted)]">
              Session sécurisée HttpOnly · Mots de passe hachés scrypt ·{" "}
              <Link href="/confidentialite" className="underline">
                RGPD
              </Link>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
