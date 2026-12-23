import Link from "next/link";
import { SeoGuideShell } from "@/components/SeoGuideShell";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Plan SPF Finances & Tax-on-web : suivi budget Belgique",
  description:
    "Suis un plan d'apurement SPF Finances en 2 phases, classe tes dépenses déductibles Tax-on-web (Cadres VII à X) et audite ton PDF MyMinfin en mémoire vive.",
  path: "/budget-spf-finances-tax-on-web",
  type: "article",
});

const TAX_CODES = [
  {
    cadre: "Cadre VIII · 1390 / 2390",
    label: "Pension / Rente alimentaire",
    detail: "Suivi des versements (réforme belge : 70 % en 2025, 60 % en 2026, 50 % dès 2027).",
  },
  {
    cadre: "Cadre X · 1361 / 2361",
    label: "Épargne-pension (3e pilier)",
    detail: "Alerte automatique sur la zone piège fiscale entre 1\u00A0051\u00A0€ et 1\u00A0260\u00A0€.",
  },
  {
    cadre: "Cadre IX · 1353 / 2353",
    label: "Assurance-vie / Épargne à long terme",
    detail: "Collecte des primes annuelles pour la fiche 281.61 (plafond 2\u00A0450\u00A0€).",
  },
  {
    cadre: "Cadre VII · 1437 / 2437",
    label: "Dividendes (précompte mobilier)",
    detail: "Suivi du précompte retenu récupérable jusqu'à 833\u00A0€ de dividendes.",
  },
];

const FAQS = [
  {
    q: "Ankora est-elle affiliée au SPF Finances ou à MyMinfin ?",
    a: "Non. Ankora est un outil indépendant d'organisation personnelle. Pour ta sécurité, la soumission officielle reste toujours réservée au portail MyMinfin (itsme / eID). Ankora prépare ton récapitulatif indicatif à vérifier avant validation.",
  },
  {
    q: "Comment Ankora gère-t-elle un plan d'apurement SPF en deux étapes ?",
    a: "Chaque engagement peut combiner une phase de mensualités régulières (par exemple 6 × 100 €) et une échéance finale renégociable. Une seule source calendrier aligne ton tableau de bord, tes factures, ta projection 12 mois et tes versements Tax-on-web.",
  },
  {
    q: "Mon PDF MyMinfin est-il stocké sur un serveur ?",
    a: "Non. L'auditeur de déclaration / PDS MyMinfin analyse ton fichier PDF uniquement en mémoire vive (RAM) puis le détruit immédiatement : aucun document fiscal original n'est conservé sur le serveur.",
  },
  {
    q: "Puis-je désactiver les modules fiscaux belges si je vis en France ou au Luxembourg ?",
    a: "Oui, en un clic depuis Profil → Fonctionnalités actives. Les modules SPF Finances et Tax-on-web sont 100 % optionnels.",
  },
];

export default function BudgetSpfTaxOnWebPage() {
  return (
    <SeoGuideShell
      slug="/budget-spf-finances-tax-on-web"
      breadcrumbLabel="SPF Finances & Tax-on-web (Belgique)"
      badge="Modules optionnels Belgique · Outil indicatif indépendant"
      title="Plan d'apurement SPF Finances & préparation Tax-on-web en Belgique"
      lead="Quand on gère un plan d'apurement SPF avec solde final renégociable et ses déductions annuelles (épargne-pension, pension alimentaire, titres-services, dons), tout garder aligné mois par mois évite les mauvaises surprises."
      faqs={FAQS}
    >
      <section className="apple-card space-y-3 p-6">
        <h2 className="text-[20px] font-bold text-white">
          1. Piloter un plan d&apos;apurement SPF sans fausser ton budget annuel
        </h2>
        <p className="text-[14px] leading-relaxed text-slate-300">
          Un plan d&apos;apurement temporaire (par exemple 6 mensualités fixes suivies d&apos;un
          solde final à renégocier) pose deux pièges classiques dans les apps budgétaires :
          annualiser la mensualité sur 12 mois alors qu&apos;elle s&apos;arrête au bout de 6 mois,
          ou oublier la date de renégociation jusqu&apos;à la dernière semaine.
        </p>
        <p className="text-[14px] leading-relaxed text-slate-300">
          Dans Ankora, un seul échéancier calendrier pilote à la fois ton{" "}
          <strong className="text-white">vrai disponible mensuel</strong>, ta{" "}
          <strong className="text-white">projection sur 12 mois</strong>, un marqueur explicite{" "}
          <strong className="text-amber-300">« Renégociation prévue »</strong> avant l&apos;échéance
          finale et la collecte automatique des mensualités déjà payées.
        </p>
      </section>

      <section className="apple-card space-y-4 p-6">
        <h2 className="text-[20px] font-bold text-white">
          2. Préparer ses codes Tax-on-web tout au long de l&apos;année
        </h2>
        <p className="text-[14px] leading-relaxed text-slate-300">
          Au lieu de courir après tes preuves de paiement en juin, chaque dépense déductible classée
          dans Ankora alimente automatiquement ton dossier fiscal annuel par cadre officiel :
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {TAX_CODES.map((c) => (
            <div
              key={c.cadre}
              className="rounded-[18px] border border-white/10 bg-white/[0.03] p-4"
            >
              <p className="font-mono text-[11px] font-semibold text-teal-300">{c.cadre}</p>
              <p className="mt-1 text-[14.5px] font-bold text-white">{c.label}</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">{c.detail}</p>
            </div>
          ))}
        </div>
        <p className="text-[12.5px] leading-relaxed text-slate-400">
          Avertissement indicatif : Ankora est un outil personnel d&apos;organisation et ne remplace
          jamais un comptable ni la vérification officielle sur MyMinfin / Tax-Calc.
        </p>
      </section>

      <section className="apple-card space-y-3 p-6">
        <h2 className="text-[20px] font-bold text-white">
          3. Auditeur PDF MyMinfin en mémoire vive + export CSV/PDF
        </h2>
        <p className="text-[14px] leading-relaxed text-slate-300">
          Tu peux déposer ta proposition de déclaration simplifiée (PDS) ou ton récapitulatif PDF
          MyMinfin pour repérer rapidement les rubriques à vérifier. Le fichier est analysé
          strictement en RAM puis détruit — zéro conservation serveur.
        </p>
        <p className="text-[13.5px] text-slate-300">
          Combine ce suivi fiscal avec notre{" "}
          <Link
            href="/lissage-factures-annuelles"
            className="font-semibold text-teal-300 underline-offset-2 hover:underline"
          >
            méthode de lissage annuel
          </Link>{" "}
          et le{" "}
          <Link
            href="/simulateur-reste-a-vivre"
            className="font-semibold text-teal-300 underline-offset-2 hover:underline"
          >
            simulateur de reste à vivre
          </Link>
          .
        </p>
      </section>
    </SeoGuideShell>
  );
}
