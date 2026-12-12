import Link from "next/link";
import { ArrowLeft, Cookie, ShieldCheck, Lock, CheckCircle2, ExternalLink } from "lucide-react";

export const metadata = {
  title: "Politique de cookies — Ankora",
  description:
    "Politique de cookies transparente et conforme RGPD / ePrivacy (Belgique & UE) pour l'application Ankora.",
};

export default function CookiesPage() {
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
          <span className="rounded-full border border-[var(--green)]/35 bg-[var(--green-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--green)]">
            0 traceur publicitaire
          </span>
        </div>

        <header className="apple-hero mb-6 p-6">
          <div className="flex items-center gap-3">
            <span className="apple-btn-primary flex h-11 w-11 items-center justify-center rounded-[14px]">
              <Cookie className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-[22px] font-bold tracking-tight">Politique de cookies</h1>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Conforme au RGPD (UE 2016/679), à la directive ePrivacy et aux recommandations de l&apos;APD Belgique
              </p>
            </div>
          </div>
          <p className="mt-4 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            Chez Ankora, la gestion de votre budget personnel reste strictement privée. Nous n&apos;installons{" "}
            <strong className="text-[var(--text-primary)]">aucun cookie publicitaire ni de suivi tiers</strong>{" "}
            (pas de Google Analytics, pas de Meta Pixel, pas de régie publicitaire).
          </p>
        </header>

        <div className="space-y-4">
          <section className="apple-card space-y-3 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Lock className="h-4 w-4 text-[var(--brand-strong)]" />
              1. Cookies strictement nécessaires (exemptés de consentement)
            </h2>
            <div className="overflow-x-auto rounded-[14px] border border-[var(--border-subtle)]">
              <table className="w-full text-left text-[12.5px]">
                <thead className="bg-[var(--bg-control)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3.5 py-2.5">Nom</th>
                    <th className="px-3.5 py-2.5">Finalité</th>
                    <th className="px-3.5 py-2.5">Durée</th>
                    <th className="px-3.5 py-2.5">Sécurité</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono text-[var(--text-primary)]">
                      ankora_session
                    </td>
                    <td className="px-3.5 py-2.5">
                      Maintien sécurisé de votre connexion authentifiée.
                    </td>
                    <td className="px-3.5 py-2.5">30 jours</td>
                    <td className="px-3.5 py-2.5">HttpOnly, SameSite=Lax, Secure (HTTPS)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <CheckCircle2 className="h-4 w-4 text-[var(--green)]" />
              2. Mesure technique anonyme sans cookie (Vercel Analytics &amp; Speed Insights)
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Pour vérifier que l&apos;application reste rapide et stable sur mobile et ordinateur, Ankora utilise{" "}
              <strong className="text-[var(--text-primary)]">Vercel Analytics</strong> et{" "}
              <strong className="text-[var(--text-primary)]">Vercel Speed Insights</strong>. Ces outils fonctionnent{" "}
              <strong className="text-[var(--text-primary)]">sans aucun cookie</strong>, sans stockage local de suivi,
              sans empreinte persistante et sans donnée personnelle ou financière : seules des métriques techniques
              agrégées (temps de chargement, pages publiques visitées, type d&apos;appareil) sont mesurées.
            </p>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <CheckCircle2 className="h-4 w-4 text-[var(--green)]" />
              3. Stockage local navigateur (préférences &amp; mode hors-ligne)
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Votre appareil enregistre uniquement des préférences locales non transmises à des tiers :
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-[var(--text-secondary)]">
              <li>
                <code className="text-[12px]">ankora_cookie_notice_v1</code> : mémorise que vous avez pris connaissance de cette politique afin de ne pas réafficher la bannière.
              </li>
              <li>
                <code className="text-[12px]">ankora_dismissed_notifs_v1</code> : mémorise les rappels que vous avez marqués comme lus dans votre centre de notifications.
              </li>
              <li>
                <code className="text-[12px]">IndexedDB (mode hors-ligne PWA)</code> : cache local temporaire pour consulter votre budget sans réseau, automatiquement vidé lors de la déconnexion.
              </li>
            </ul>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <ShieldCheck className="h-4 w-4 text-[var(--brand-strong)]" />
              4. Vos droits & contrôle
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Vous pouvez à tout moment supprimer le cookie de session en cliquant sur{" "}
              <strong className="text-[var(--text-primary)]">Fermer la session active</strong> dans{" "}
              <em>Profil → Sécurité</em>, ou effacer le stockage du site depuis les réglages de votre navigateur.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href="/confidentialite"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                Politique de confidentialité & RGPD
              </Link>
              <a
                href="https://publiable.dev/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--brand-strong)]"
              >
                Mentions conformes via publiable.dev <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
