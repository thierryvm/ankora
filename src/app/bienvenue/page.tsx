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
  Cookie,
} from "lucide-react";

export const metadata = {
  title: "Ankora — Votre budget belge, clair, lissé et serein",
  description:
    "Maîtrisez votre reste à vivre, lissez vos factures annuelles, suivez vos plans SPF Finances et préparez Tax-on-web en toute confidentialité.",
};

export default function BienvenuePage() {
  return (
    <div className="ankora-ambient min-h-dvh text-[var(--text-primary)]">
      {/* Barre de navigation publique épurée */}
      <header className="safe-pt sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/85 pb-3 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/bienvenue" className="flex items-center gap-2.5">
            <span className="apple-btn-primary flex h-9 w-9 items-center justify-center rounded-[12px]">
              <Anchor className="h-4.5 w-4.5" />
            </span>
            <span className="text-[17px] font-bold tracking-tight">Ankora</span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/confidentialite"
              className="hidden text-[13px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] sm:inline"
            >
              Sécurité & RGPD
            </Link>
            <Link
              href="/cookies"
              className="hidden text-[13px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] sm:inline"
            >
              Cookies
            </Link>
            <Link
              href="/"
              className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold"
            >
              Ouvrir mon espace <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-12 px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
        {/* Hero flagship */}
        <section className="apple-hero relative overflow-hidden p-6 sm:p-10">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3 py-1 text-[11.5px] font-semibold text-[var(--brand-strong)]">
              <Sparkles className="h-3.5 w-3.5" />
              Pensée pour la vie réelle en Belgique · Mobile-First
            </div>

            <h1 className="mt-4 text-[32px] font-bold leading-[1.1] tracking-tight sm:text-[46px]">
              Sachez exactement ce que vous pouvez dépenser,{" "}
              <span className="display-figure-gradient">sans jamais subir une grosse facture.</span>
            </h1>

            <p className="mt-4 text-[15px] leading-relaxed text-[var(--text-secondary)] sm:text-[16px]">
              Ankora organise automatiquement vos rentrées en trois poches claires : vos charges
              fixes, vos provisions lissées (taxes, assurances, entretien) et votre vrai reste à
              vivre — avec suivi des plans SPF Finances et préparation Tax-on-web.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold"
              >
                Accéder à l&apos;application <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/confidentialite"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-5 py-3 text-[13.5px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                <ShieldCheck className="h-4 w-4 text-[var(--brand-strong)]" />
                Sécurité & RGPD
              </Link>
            </div>
          </div>

          {/* Aperçu chiffré élégant */}
          <div className="mt-8 grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-6 sm:grid-cols-3">
            {[
              {
                label: "Méthode 3 comptes",
                value: "Principal · Épargne · Vie courante",
                hint: "Fini la confusion entre argent à vivre et factures annuelles",
              },
              {
                label: "Épargne proactive",
                value: "Plancher garanti",
                hint: "Anticipe les mois plus chargés sans toucher à votre confort",
              },
              {
                label: "Confidentialité native",
                value: "AES-256-GCM · 0 pub",
                hint: "IBAN chiffrés au repos, zéro traceur tiers, export RGPD 1 clic",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 p-4"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {item.label}
                </p>
                <p className="mt-1 text-[15px] font-bold text-[var(--text-primary)]">
                  {item.value}
                </p>
                <p className="mt-1 text-[12px] leading-snug text-[var(--text-secondary)]">
                  {item.hint}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 4 piliers clés */}
        <section className="space-y-4">
          <div className="text-center">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
              Tout ce dont vous avez vraiment besoin
            </p>
            <h2 className="mt-1 text-[24px] font-bold tracking-tight sm:text-[28px]">
              Un cockpit budgétaire complet, sans complexité inutile
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              {
                icon: CalendarRange,
                title: "Lissage intelligent des factures annuelles",
                desc: "Assurance auto, taxe de circulation, précompte immobilier ou syndicat : Ankora divise chaque grosse échéance par 12 et vous rappelle quand rapatrier le montant prêt.",
              },
              {
                icon: Wallet,
                title: "Multi-comptes & cartes visuelles",
                desc: "Belfius, ING, BNP, Revolut, Keytrade ou épargne : visualisez vos cartes, vos soldes en temps réel, vos IBAN masqués par défaut et importez vos relevés CSV.",
              },
              {
                icon: Landmark,
                title: "Engagements SPF Finances & Tax-on-web",
                desc: "Suivez vos plans d'apurement modulables (renégociables) et regroupez automatiquement vos dépenses déductibles belges (pension alimentaire, épargne-pension, titres-services, dons).",
              },
              {
                icon: BellRing,
                title: "Centre de notifications proactif",
                desc: "Une cloche intelligente vous prévient avant chaque prélèvement ou rapatriement nécessaire — prête pour les alertes sur écran verrouillé iPhone (PWA).",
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

        {/* Section Sécurité & Confiance */}
        <section className="apple-card p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-xl space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--green)]">
                <Lock className="h-4 w-4" /> Sécurité & Respect de la vie privée
              </div>
              <h2 className="text-[22px] font-bold tracking-tight">
                Vos données financières vous appartiennent. Point final.
              </h2>
              <p className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                Conçue selon les standards RGPD belges et européens : aucune connexion forcée à vos
                identifiants bancaires, zéro revente, zéro cookie publicitaire, chiffrement
                AES-256-GCM des IBAN et isolation multi-utilisateurs par Row Level Security (RLS).
              </p>
              <ul className="grid grid-cols-1 gap-1.5 pt-2 text-[13px] text-[var(--text-secondary)] sm:grid-cols-2">
                {[
                  "Chiffrement IBAN AES-256-GCM",
                  "Sessions HttpOnly & hachage SHA-256",
                  "Export RGPD intégral en 1 clic",
                  "Installable sur iPhone (PWA)",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--green)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex shrink-0 flex-col gap-2.5">
              <Link
                href="/"
                className="apple-btn-primary inline-flex items-center justify-center gap-2 rounded-[15px] px-5 py-3 text-[14px] font-semibold"
              >
                <Smartphone className="h-4 w-4" /> Lancer Ankora
              </Link>
              <Link
                href="/cookies"
                className="inline-flex items-center justify-center gap-1.5 rounded-[15px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-5 py-2.5 text-[12.5px] font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
              >
                <Cookie className="h-3.5 w-3.5" /> Politique de cookies
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Pied de page légal complet */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 py-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 text-[12px] text-[var(--text-muted)] sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <Anchor className="h-4 w-4 text-[var(--brand-strong)]" />
            <span>Ankora · Gestion budgétaire personnelle (Belgique / UE)</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/confidentialite" className="hover:text-[var(--text-primary)]">
              Confidentialité & RGPD
            </Link>
            <Link href="/cookies" className="hover:text-[var(--text-primary)]">
              Politique de cookies
            </Link>
            <a
              href="https://publiable.dev/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--text-primary)]"
            >
              Conformité via Publiable
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
