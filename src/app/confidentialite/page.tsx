import Link from "next/link";
import { ArrowLeft, ShieldCheck, Lock, Database, FileCheck2, ExternalLink } from "lucide-react";

export const metadata = {
  title: "Confidentialité, Sécurité & RGPD — Ankora",
  description:
    "Politique de confidentialité, mesures de sécurité et droits RGPD de l'application Ankora.",
};

export default function ConfidentialitePage() {
  return (
    <div className="ankora-ambient min-h-dvh text-[var(--text-primary)]">
      <div className="safe-pt-page mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-2 text-[13px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
          >
            <ArrowLeft className="h-4 w-4" /> Retour à Ankora
          </Link>
          <span className="rounded-full border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-strong)]">
            RGPD · UE / Belgique
          </span>
        </div>

        <header className="apple-hero mb-6 p-6">
          <div className="flex items-center gap-3">
            <span className="apple-btn-primary flex h-11 w-11 items-center justify-center rounded-[14px]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-[22px] font-bold tracking-tight">
                Confidentialité, Sécurité & RGPD
              </h1>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Transparence complète sur vos données financières personnelles
              </p>
            </div>
          </div>
          <p className="mt-4 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            Ankora est conçue selon le principe de <strong className="text-[var(--text-primary)]">Privacy by Design</strong> :
            vos données budgétaires vous appartiennent exclusivement, ne sont jamais revendues ni partagées à des tiers publicitaires,
            et sont protégées par des standards cryptographiques modernes.
          </p>
        </header>

        <div className="space-y-4">
          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Database className="h-4 w-4 text-[var(--brand-strong)]" />
              1. Données traitées & finalité stricte
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Nous collectons uniquement les données nécessaires au fonctionnement de votre budget personnel :
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-[var(--text-secondary)]">
              <li>Identifiants de compte : adresse e-mail, nom d&apos;affichage et empreinte chiffrée du mot de passe.</li>
              <li>Données budgétaires saisies par vos soins : comptes, soldes, factures récurrentes, provisions lissées, engagements et opérations.</li>
              <li>Données bancaires optionnelles : numéro de compte IBAN (chiffré au repos) et 4 derniers chiffres d&apos;identification de carte. <strong className="text-[var(--text-primary)]">Ankora ne demande et ne stocke jamais les 16 chiffres d&apos;une carte bancaire ni son code CVV.</strong></li>
            </ul>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Lock className="h-4 w-4 text-[var(--brand-strong)]" />
              2. Mesures de sécurité techniques
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-[var(--text-secondary)]">
              <li><strong className="text-[var(--text-primary)]">Chiffrement des IBAN au repos (AES-256-GCM)</strong> avec vecteur d&apos;initialisation unique et tag d&apos;authenticité, plus masquage par défaut sur l&apos;interface (auto-masquage 15 secondes).</li>
              <li><strong className="text-[var(--text-primary)]">Mots de passe & sessions</strong> : hachage lent <code className="text-[12px]">scrypt</code> avec sel aléatoire individuel, tokens de session hachés en SHA-256 en base, cookies <code className="text-[12px]">HttpOnly</code> / <code className="text-[12px]">SameSite=Lax</code> / <code className="text-[12px]">Secure</code>.</li>
              <li><strong className="text-[var(--text-primary)]">Isolation multi-utilisateurs</strong> : en déploiement public (Supabase), chaque table est protégée par des règles PostgreSQL <em>Row Level Security (RLS)</em> garantissant qu&apos;aucun utilisateur ne peut accéder aux lignes d&apos;un autre.</li>
              <li><strong className="text-[12px] text-[var(--text-primary)]">Défense applicative</strong> : requêtes SQL 100 % paramétrées, validation Zod stricte, protection CSRF sur l&apos;origine des requêtes, limitation anti-brute-force et en-têtes HTTP de sécurité (HSTS, X-Frame-Options, nosniff).</li>
            </ul>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <FileCheck2 className="h-4 w-4 text-[var(--brand-strong)]" />
              3. Vos droits RGPD (Accès, Portabilité, Effacement)
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Conformément au Règlement Général sur la Protection des Données (UE 2016/679), vous disposez à tout moment :
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-[var(--text-secondary)]">
              <li><strong className="text-[var(--text-primary)]">Droit à la portabilité</strong> : exportez l&apos;intégralité de vos données en JSON ou CSV en un clic depuis <em>Profil → Sécurité</em>.</li>
              <li><strong className="text-[var(--text-primary)]">Droit de rectification & d&apos;effacement</strong> : modifiez ou supprimez vos comptes, IBAN et opérations immédiatement.</li>
              <li><strong className="text-[var(--text-primary)]">Autorité de contrôle (Belgique)</strong> : Autorité de protection des données (APD) — <span className="underline">autoriteprotectiondonnees.be</span>.</li>
            </ul>
          </section>

          <section className="apple-card flex flex-wrap items-center justify-between gap-3 border-[var(--brand)]/30 p-5">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                Conformité maintenue avec Publiable
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                Politique prête à être synchronisée avec les mentions sourcées générées sur publiable.dev lors de la mise en production finale (Vercel + Supabase UE).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/cookies"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-2 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                Politique de cookies
              </Link>
              <a
                href="https://publiable.dev/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/40 bg-[var(--brand-soft)] px-3.5 py-2 text-[12px] font-semibold text-[var(--brand-strong)] transition active:scale-95"
              >
                publiable.dev <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
