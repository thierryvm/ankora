import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, ShieldCheck } from "lucide-react";
import { AnkoraLogoMark } from "./AnkoraLogo";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

export interface SeoGuideFaqItem {
  q: string;
  a: string;
}

export interface SeoGuideLink {
  href: string;
  title: string;
  desc: string;
}

export const SEO_PILLAR_GUIDES: SeoGuideLink[] = [
  {
    href: "/vrai-disponible-budget",
    title: "Calculer son vrai disponible",
    desc: "Pourquoi le solde bancaire trompe, et comment isoler ce qui est vraiment libre.",
  },
  {
    href: "/lissage-factures-annuelles",
    title: "Lissage des factures annuelles",
    desc: "Diviser assurance, eau, taxe voiture et entretien par 12 pour zéro mauvaise surprise.",
  },
  {
    href: "/simulateur-reste-a-vivre",
    title: "Simulateur reste à vivre 50/30/20",
    desc: "Calcule gratuitement ton vrai disponible mensuel et quotidien sans inscription.",
  },
  {
    href: "/budget-spf-finances-tax-on-web",
    title: "SPF Finances & Tax-on-web (Belgique)",
    desc: "Suivre un plan d'apurement en 2 phases, préparer ses codes fiscaux et auditer MyMinfin.",
  },
];

interface SeoGuideShellProps {
  slug: string;
  breadcrumbLabel: string;
  badge: string;
  title: string;
  lead: string;
  publishedIso?: string;
  updatedIso?: string;
  faqs: SeoGuideFaqItem[];
  children: React.ReactNode;
}

export function SeoGuideShell({
  slug,
  breadcrumbLabel,
  badge,
  title,
  lead,
  publishedIso = "2026-12-19",
  updatedIso = "2026-12-19",
  faqs,
  children,
}: SeoGuideShellProps) {
  const canonicalUrl = `${SITE_URL}${slug}`;
  const otherGuides = SEO_PILLAR_GUIDES.filter((g) => g.href !== slug);

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description: lead,
    inLanguage: "fr",
    datePublished: publishedIso,
    dateModified: updatedIso,
    mainEntityOfPage: canonicalUrl,
    author: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Ankora",
        item: SITE_URL,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: breadcrumbLabel,
        item: canonicalUrl,
      },
    ],
  };

  const faqJsonLd =
    faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((item) => ({
            "@type": "Question",
            name: item.q,
            acceptedAnswer: {
              "@type": "Answer",
              text: item.a,
            },
          })),
        }
      : null;

  return (
    <div className="ankora-ambient ankora-landing-dark relative min-h-dvh overflow-x-clip text-[#f5f5f7]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}

      {/* En-tête sobre */}
      <header className="safe-pt sticky top-0 z-30 border-b border-white/[0.08] bg-[#07090e]/90 pb-3 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="group flex items-center gap-2.5">
            <AnkoraLogoMark className="h-8 w-8 shrink-0" />
            <div>
              <span className="block text-[16px] font-bold leading-none text-white">Ankora</span>
              <span className="mt-0.5 block text-[10px] text-slate-400">
                Budget · Lissage · Projection
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/simulateur-reste-a-vivre"
              className="hidden rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-[12px] font-semibold text-slate-200 transition hover:border-teal-400/50 hover:text-white sm:inline-flex"
            >
              Simulateur gratuit
            </Link>
            <Link
              href="/bienvenue"
              className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold"
            >
              Ouvrir Ankora <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-10 px-4 pb-20 pt-8 sm:px-6 sm:pt-10">
        {/* Fil d'Ariane */}
        <nav aria-label="Fil d'Ariane" className="flex flex-wrap items-center gap-1.5 text-[12px] text-slate-400">
          <Link href="/" className="inline-flex items-center gap-1 transition hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Accueil Ankora
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
          <span className="font-medium text-teal-300">{breadcrumbLabel}</span>
        </nav>

        {/* Hero éditorial */}
        <header className="apple-hero space-y-4 p-6 sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/35 bg-teal-500/12 px-3 py-1 text-[11.5px] font-semibold text-teal-200">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
            {badge}
          </span>
          <h1 className="text-[28px] font-extrabold leading-[1.12] tracking-tight text-white sm:text-[40px]">
            {title}
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-slate-300 sm:text-[16px]">
            {lead}
          </p>
        </header>

        {/* Contenu principal de la page pilier */}
        <article className="space-y-6">{children}</article>

        {/* FAQ dédiée (synchronisée JSON-LD FAQPage) */}
        {faqs.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-[22px] font-bold tracking-tight text-white">
              Questions fréquentes
            </h2>
            <div className="space-y-3">
              {faqs.map((item) => (
                <div
                  key={item.q}
                  className="apple-card space-y-2 p-5"
                >
                  <h3 className="text-[15px] font-semibold text-white">{item.q}</h3>
                  <p className="text-[13.5px] leading-relaxed text-slate-300">{item.a}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* CTA sobre et honnête */}
        <section className="relative overflow-hidden rounded-[28px] border border-teal-400/30 bg-[linear-gradient(145deg,rgba(20,184,166,0.18)_0%,rgba(12,16,24,0.96)_58%,rgba(10,132,255,0.14)_100%)] p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl space-y-2">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-teal-300">
                Gratuit pendant tout le lancement · 0 connexion bancaire
              </p>
              <h2 className="text-[22px] font-bold leading-snug text-white">
                Applique cette méthode automatiquement dans Ankora
              </h2>
              <p className="text-[13.5px] leading-relaxed text-slate-300">
                Multi-comptes, vrai disponible, lissage annuel, import CSV/PDF en mémoire vive et
                projection 12 mois — hébergé en UE, sans pub ni revente de données.
              </p>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[12px] text-slate-300">
                <li className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" /> Sans carte bancaire
                </li>
                <li className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" /> Passkey &amp; 2FA
                </li>
                <li className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" /> Export &amp; effacement RGPD
                </li>
              </ul>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link
                href="/bienvenue"
                className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-3 text-[13.5px] font-semibold"
              >
                Créer mon espace gratuit <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Maillage interne vers les autres guides piliers */}
        <section className="space-y-3.5">
          <h2 className="text-[18px] font-bold text-white">Autres guides pratiques Ankora</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {otherGuides.map((g) => (
              <Link
                key={g.href}
                href={g.href}
                className="ankora-bento-card flex flex-col justify-between p-4 transition hover:border-teal-400/40"
              >
                <div>
                  <h3 className="text-[14px] font-bold text-white">{g.title}</h3>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">{g.desc}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-teal-300">
                  Lire le guide <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.08] bg-[#07090e]/95 py-7">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-3 px-4 text-[12px] text-slate-400 sm:flex-row sm:px-6">
          <span>Ankora · Outil personnel indicatif d&apos;organisation budgétaire (UE)</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/" className="hover:text-white">Accueil</Link>
            <Link href="/confidentialite" className="hover:text-white">Confidentialité</Link>
            <Link href="/cookies" className="hover:text-white">Cookies</Link>
            <Link href="/mentions-legales" className="hover:text-white">Mentions légales</Link>
            <Link href="/mentions-legales#contact" className="text-teal-300 hover:underline">Contact</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
