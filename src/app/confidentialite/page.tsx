import Link from "next/link";
import { ArrowLeft, ShieldCheck, Lock, Database, FileCheck2, Clock, UserCheck } from "lucide-react";
import { PublicContactForm } from "@/components/PublicContactForm";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Confidentialité, Sécurité & RGPD",
  description:
    "Politique de confidentialité, responsable de traitement, durées de conservation, mesures de sécurité et droits RGPD de l'application Ankora.",
  path: "/confidentialite",
});

export default function ConfidentialitePage() {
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
          <span className="rounded-full border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-strong)]">
            RGPD · Données hébergées en UE
          </span>
        </div>

        <header className="apple-hero mb-6 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="apple-btn-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-[22px] font-bold tracking-tight">
                Confidentialité, Sécurité &amp; RGPD
              </h1>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Transparence complète sur tes données financières personnelles
              </p>
            </div>
          </div>
          <p className="mt-4 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            Ankora est conçue selon le principe de{" "}
            <strong className="text-[var(--text-primary)]">Privacy by Design</strong> : tes données
            budgétaires t&apos;appartiennent exclusivement, ne sont jamais revendues ni partagées à
            des tiers publicitaires, et sont protégées par des standards cryptographiques modernes.
          </p>
        </header>

        <div className="space-y-4">
          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <UserCheck className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              1. Responsable de traitement &amp; contact
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Le responsable du traitement des données personnelles collectées sur{" "}
              <strong className="text-[var(--text-primary)]">ankora.be</strong> est{" "}
              <strong className="text-[var(--text-primary)]">Thierry Vanmeeteren</strong>, éditeur
              indépendant du projet Ankora (Belgique, Union européenne). Pour toute question ou
              demande liée à tes données personnelles, utilise le{" "}
              <a
                href="#contact"
                className="font-semibold text-[var(--brand-strong)] underline-offset-2 hover:underline"
              >
                formulaire de contact RGPD ci-dessous
              </a>{" "}
              ou l&apos;onglet <strong className="text-[var(--text-primary)]">Profil → Retours</strong>{" "}
              si tu es connecté.
            </p>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Database className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              2. Données traitées &amp; finalité stricte
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Ankora collecte uniquement les données nécessaires au fonctionnement de ton budget
              personnel (exécution du service que tu demandes) :
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-[var(--text-secondary)]">
              <li>
                Identifiants de compte : adresse e-mail, nom d&apos;affichage et empreinte chiffrée
                du mot de passe.
              </li>
              <li>
                Données budgétaires que tu saisis : comptes, soldes, factures récurrentes,
                provisions lissées, engagements, opérations et pièces fiscales optionnelles.
              </li>
              <li>
                Données bancaires facultatives : numéro de compte IBAN (chiffré au repos) et 4
                derniers chiffres d&apos;identification de carte.{" "}
                <strong className="text-[var(--text-primary)]">
                  Ankora ne demande et ne stocke jamais les 16 chiffres d&apos;une carte bancaire,
                  son code CVV ni tes identifiants de connexion bancaire.
                </strong>
              </li>
              <li>
                Relevés CSV / PDF importés : analysés uniquement en mémoire vive (RAM) pour en
                extraire les opérations, puis immédiatement détruits — aucun fichier original
                n&apos;est conservé sur le serveur.
              </li>
            </ul>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Clock className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              3. Durées de conservation &amp; localisation des données
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-[var(--text-secondary)]">
              <li>
                <strong className="text-[var(--text-primary)]">Données du compte &amp; budget</strong>{" "}
                : conservées tant que ton compte reste actif, et supprimées immédiatement si tu
                demandes la suppression de ton compte, avec la fiche de connexion Google ou V1 liée
                à ton adresse vérifiée (en un clic depuis <em>Profil → Sécurité</em>{" "}
                ou via le <a href="#contact" className="font-semibold text-[var(--brand-strong)] hover:underline">formulaire de contact RGPD</a>).
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Sessions authentifiées</strong> :
                valables 30 jours maximum, ou révoquées immédiatement à la déconnexion.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Fichiers importés (CSV / PDF)</strong>{" "}
                : 0 seconde de conservation serveur (traitement strictement en mémoire vive).
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Localisation</strong> : base de
                données PostgreSQL hébergée en Union européenne (Supabase UE) ; interface web
                distribuée via Vercel (HTTPS / TLS 1.3).
              </li>
            </ul>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Lock className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              4. Mesures de sécurité techniques
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-[var(--text-secondary)]">
              <li>
                <strong className="text-[var(--text-primary)]">
                  Chiffrement des données sensibles au repos (AES-256-GCM)
                </strong>{" "}
                avec vecteur d&apos;initialisation unique et tag d&apos;authenticité, plus masquage
                par défaut des IBAN sur l&apos;interface (auto-masquage 15 secondes).
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">
                  Mots de passe, Passkey &amp; 2FA
                </strong>{" "}
                : hachage lent <code className="text-[12px]">scrypt</code> avec sel aléatoire
                individuel, tokens de session hachés en SHA-256 en base, cookies{" "}
                <code className="text-[12px]">HttpOnly</code> /{" "}
                <code className="text-[12px]">SameSite=Lax</code> /{" "}
                <code className="text-[12px]">Secure</code>, clés d&apos;accès Passkey (WebAuthn) et
                double authentification TOTP.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Isolation multi-utilisateurs</strong>{" "}
                : le serveur filtre chaque requête par identifiant utilisateur, et l&apos;accès direct
                aux tables de la base est fermé (Row Level Security).
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Défense applicative</strong> :
                requêtes SQL 100 % paramétrées, validation Zod stricte, protection CSRF sur
                l&apos;origine des requêtes, limitation anti-brute-force et en-têtes HTTP de
                sécurité (HSTS, CSP, X-Frame-Options, nosniff).
              </li>
            </ul>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <FileCheck2 className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              5. Tes droits RGPD (Accès, Portabilité, Effacement)
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Conformément au Règlement Général sur la Protection des Données (UE 2016/679), tu
              disposes à tout moment des droits suivants :
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-[var(--text-secondary)]">
              <li>
                <strong className="text-[var(--text-primary)]">Droit à la portabilité</strong> :
                exporte l&apos;intégralité de tes données en JSON ou CSV en un clic depuis{" "}
                <em>Profil → Sécurité</em>.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">
                  Droit de rectification &amp; d&apos;effacement
                </strong>{" "}
                : modifie ou supprime tes comptes, IBAN et opérations immédiatement, ou supprime
                intégralement ton compte.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">
                  Autorité de contrôle (Belgique)
                </strong>{" "}
                : Autorité de protection des données (APD) —{" "}
                <a
                  href="https://www.autoriteprotectiondonnees.be/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-[var(--text-primary)]"
                >
                  autoriteprotectiondonnees.be
                </a>
                .
              </li>
            </ul>
          </section>

          <PublicContactForm
            defaultTopic="rgpd"
            heading="Exercer tes droits RGPD ou poser une question"
            subtitle="Ta demande arrive directement dans l'espace d'administration d'Ankora — réponse sous 30 jours maximum conformément au RGPD."
          />

          <section className="apple-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Autres informations légales
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                Consulte aussi le détail des cookies techniques et les mentions légales d&apos;Ankora.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/cookies"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-2 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                Politique de cookies
              </Link>
              <Link
                href="/mentions-legales"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/40 bg-[var(--brand-soft)] px-3.5 py-2 text-[12px] font-semibold text-[var(--brand-strong)] transition active:scale-95"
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
