import Link from "next/link";
import { ArrowLeft, Cookie, ShieldCheck, Lock, CheckCircle2 } from "lucide-react";
import { CookieResetControls } from "@/components/CookieResetControls";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Politique de cookies",
  description:
    "Politique de cookies transparente et conforme RGPD / ePrivacy (Belgique & UE) pour l'application Ankora.",
  path: "/cookies",
});

export default function CookiesPage() {
  return (
    <div className="ankora-ambient min-h-dvh text-[var(--text-primary)]">
      <div className="safe-pt-page mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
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

        <header className="apple-hero mb-6 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="apple-btn-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]">
              <Cookie className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-[22px] font-bold tracking-tight">Politique de cookies</h1>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Conforme au RGPD (UE 2016/679), à la directive ePrivacy et aux recommandations de
                l&apos;APD Belgique
              </p>
            </div>
          </div>
          <p className="mt-4 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            Chez Ankora, la gestion de ton budget personnel reste strictement privée. Nous
            n&apos;installons{" "}
            <strong className="text-[var(--text-primary)]">
              aucun cookie publicitaire ni de suivi tiers
            </strong>{" "}
            (pas de Google Analytics, pas de Meta Pixel, pas de régie publicitaire).
          </p>
        </header>

        <div className="space-y-4">
          <section className="apple-card space-y-3 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Lock className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              1. Cookies strictement nécessaires (exemptés de consentement)
            </h2>

            {/* Vue mobile en carte empilée (aucune colonne coupée sur 390 px) */}
            <div className="space-y-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3.5 text-[12.5px] sm:hidden">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  ankora_session
                </span>
                <span className="rounded-full bg-[var(--green-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--green)]">
                  30 jours
                </span>
              </div>
              <dl className="space-y-1.5 text-[12px] text-[var(--text-secondary)]">
                <div>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Finalité
                  </dt>
                  <dd>Maintien sécurisé de ta connexion authentifiée.</dd>
                </div>
                <div>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Sécurité
                  </dt>
                  <dd className="font-mono text-[11.5px] text-[var(--text-primary)]">
                    HttpOnly, SameSite=Lax, Secure (HTTPS)
                  </dd>
                </div>
              </dl>
            </div>

            {/* Tableau desktop / tablette */}
            <div className="hidden overflow-x-auto rounded-[14px] border border-[var(--border-subtle)] sm:block">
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
                      Maintien sécurisé de ta connexion authentifiée.
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">30 jours</td>
                    <td className="px-3.5 py-2.5">HttpOnly, SameSite=Lax, Secure (HTTPS)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--green)]" />
              2. Mesure technique anonyme sans cookie (Vercel Analytics &amp; Speed Insights)
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Pour vérifier que l&apos;application reste rapide et stable sur mobile et ordinateur,
              Ankora utilise{" "}
              <strong className="text-[var(--text-primary)]">Vercel Analytics</strong> et{" "}
              <strong className="text-[var(--text-primary)]">Vercel Speed Insights</strong>. Ces
              outils fonctionnent{" "}
              <strong className="text-[var(--text-primary)]">sans aucun cookie</strong>, sans
              stockage local de suivi, sans empreinte persistante et sans donnée personnelle ou
              financière : seules des métriques techniques agrégées (temps de chargement, pages
              publiques visitées, type d&apos;appareil) sont mesurées.
            </p>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--green)]" />
              3. Stockage local navigateur (préférences &amp; mode hors-ligne)
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Ton appareil enregistre uniquement des préférences locales non transmises à des tiers :
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-[var(--text-secondary)]">
              <li>
                <code className="text-[12px]">ankora_cookie_notice_v1</code> : mémorise que tu as
                pris connaissance de cette politique afin de ne pas réafficher la bannière.
              </li>
              <li>
                <code className="text-[12px]">ankora_dismissed_notifs_v1</code> : garde les
                rappels marqués comme lus sans réseau, le temps de les enregistrer dans ton compte.
              </li>
              <li>
                <code className="text-[12px]">IndexedDB (mode hors-ligne PWA)</code> : cache local
                temporaire pour consulter ton budget sans réseau, automatiquement vidé lors de la
                déconnexion.
              </li>
            </ul>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              4. Tes droits &amp; contrôle
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Tu peux à tout moment supprimer tes préférences locales, le cache hors-ligne ou le
              cookie de session (<code className="text-[12px]">ankora_session</code>) en un clic
              ci-dessous, ou depuis <em>Profil → Sécurité</em> :
            </p>
            <CookieResetControls />
            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                href="/confidentialite"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                Confidentialité &amp; RGPD
              </Link>
              <Link
                href="/mentions-legales"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--brand-strong)]"
              >
                Mentions légales
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
