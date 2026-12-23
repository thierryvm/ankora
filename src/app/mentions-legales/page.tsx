import Link from "next/link";
import { ArrowLeft, Scale, ShieldCheck, Mail, Server, FileText } from "lucide-react";
import { PublicContactForm } from "@/components/PublicContactForm";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Mentions légales",
  description:
    "Mentions légales, éditeur indépendant, hébergement européen et conditions d'utilisation de l'application budgétaire francophone Ankora.",
  path: "/mentions-legales",
});

export default function MentionsLegalesPage() {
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
            Projet indépendant UE
          </span>
        </div>

        <header className="apple-hero mb-6 p-6">
          <div className="flex items-center gap-3">
            <span className="apple-btn-primary flex h-11 w-11 items-center justify-center rounded-[14px]">
              <Scale className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-[22px] font-bold tracking-tight">Mentions légales</h1>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Informations réglementaires et transparence · ankora.be
              </p>
            </div>
          </div>
          <p className="mt-4 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            Ankora (<strong className="text-[var(--text-primary)]">https://ankora.be</strong>) est une
            application web et mobile francophone d&apos;organisation budgétaire personnelle conçue et
            éditée de manière indépendante en Belgique (Union européenne).
          </p>
        </header>

        <div className="space-y-4">
          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <FileText className="h-4 w-4 text-[var(--brand-strong)]" />
              1. Éditeur & Contact
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Projet :</strong> Ankora — Application
              francophone de gestion budgétaire personnelle.
              <br />
              <strong className="text-[var(--text-primary)]">Responsable de publication :</strong>{" "}
              Thierry Vanmeeteren — éditeur indépendant à titre non commercial (particulier résidant
              en Belgique, Union européenne). Les coordonnées professionnelles complètes et le
              numéro d&apos;entreprise BCE seront publiés sur cette page dès l&apos;ouverture
              éventuelle d&apos;une activité commerciale.
              <br />
              <strong className="text-[var(--text-primary)]">Contact :</strong> via le{" "}
              <a
                href="#contact"
                className="font-semibold text-[var(--brand-strong)] underline-offset-2 hover:underline"
              >
                formulaire de contact intégré ci-dessous
              </a>{" "}
              (ou depuis <strong className="text-[var(--text-primary)]">Profil → Retours</strong>{" "}
              une fois connecté).
            </p>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Server className="h-4 w-4 text-[var(--brand-strong)]" />
              2. Hébergement & Infrastructure
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              <li>
                <strong className="text-[var(--text-primary)]">Application Web :</strong> hébergée sur
                Vercel (réseau Edge sécurisé HTTPS / TLS 1.3).
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Base de données :</strong> PostgreSQL
                hébergé en Union européenne (Supabase UE) avec accès direct aux tables fermé (Row Level
                Security), requêtes filtrées par utilisateur et chiffrement AES-256-GCM des champs sensibles.
              </li>
            </ul>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <ShieldCheck className="h-4 w-4 text-[var(--green)]" />
              3. Caractère indicatif, exactitude des calculs &amp; limitation de responsabilité
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Ankora est exclusivement un outil personnel d&apos;organisation et de visualisation
              budgétaire. L&apos;application ne fournit{" "}
              <strong className="text-[var(--text-primary)]">
                aucun conseil financier, juridique, bancaire, fiscal ou d&apos;investissement
              </strong>
              , et n&apos;est affiliée à aucun établissement bancaire ni au SPF Finances.
            </p>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Obligation de vérification :</strong>{" "}
              bien qu&apos;Ankora mette tout en œuvre pour fournir des calculs fiables et ajustés
              aux informations que tu saisis, aucun logiciel n&apos;est totalement à l&apos;abri
              d&apos;une erreur informatique, d&apos;une mauvaise interprétation ou d&apos;une
              évolution légale. L&apos;ensemble des soldes calculés, projections 12 mois,
              estimations d&apos;épargne et résultats fiscaux sont fournis{" "}
              <strong className="text-[var(--text-primary)]">à titre purement indicatif</strong>{" "}
              (obligation de moyens uniquement). Pense toujours à vérifier tes soldes réels auprès
              de ta banque et tes montants officiels sur MyMinfin avant toute décision financière
              ou validation fiscale.
            </p>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Signalement d&apos;anomalie :</strong>{" "}
              si tu constates un bug, un écart de calcul ou une incohérence d&apos;affichage,
              signale-le directement via l&apos;onglet{" "}
              <strong className="text-[var(--text-primary)]">Profil → Retours</strong> intégré à
              l&apos;application (Bug, Idée, Cohérence UI ou Question), ou via le{" "}
              <a
                href="#contact"
                className="font-semibold text-[var(--brand-strong)] hover:underline"
              >
                formulaire de contact ci-dessous
              </a>
              .
            </p>
          </section>

          <section className="apple-card space-y-2.5 p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold">
              <Mail className="h-4 w-4 text-[var(--brand-strong)]" />
              4. Données personnelles & Propriété intellectuelle
            </h2>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              L&apos;ensemble des textes, interfaces, illustrations et éléments graphiques d&apos;Ankora
              sont protégés par le droit d&apos;auteur. Pour tout renseignement relatif au RGPD ou pour
              exercer tes droits d&apos;accès, d&apos;export ou d&apos;effacement, consulte nos pages
              dédiées ou utilise le{" "}
              <a
                href="#contact"
                className="font-semibold text-[var(--brand-strong)] hover:underline"
              >
                formulaire ci-dessous
              </a>
              .
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href="/confidentialite"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                Confidentialité &amp; RGPD
              </Link>
              <Link
                href="/cookies"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
              >
                Politique de cookies
              </Link>
            </div>
          </section>

          <PublicContactForm
            defaultTopic="question"
            heading="Contacter l'éditeur d'Ankora"
            subtitle="Question, remarque ou demande RGPD : ton message est transmis directement dans l'espace d'administration d'Ankora."
          />
        </div>
      </div>
    </div>
  );
}
