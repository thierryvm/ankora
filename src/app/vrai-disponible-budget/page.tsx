import Link from "next/link";
import { SeoGuideShell } from "@/components/SeoGuideShell";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Vrai disponible budget : calculer ton reste à vivre réel",
  description:
    "Pourquoi le solde affiché par ta banque est trompeur : calcule ton vrai disponible du jour compte par compte, sans connexion bancaire ni identifiants.",
  path: "/vrai-disponible-budget",
  type: "article",
});

const FAQS = [
  {
    q: "Quelle est la différence entre solde bancaire et vrai disponible ?",
    a: "Le solde bancaire affiche uniquement ce qui est déjà sorti de ton compte. Le vrai disponible soustrait d'avance les factures fixes encore attendues avant la fin du mois, tes provisions lissées et ton épargne protégée.",
  },
  {
    q: "Faut-il connecter sa banque pour connaître son vrai disponible ?",
    a: "Non. Ankora ne demande jamais tes identifiants bancaires et n'utilise aucun agrégateur PSD2. Tu saisis tes achats en quelques secondes ou importes un relevé CSV ou PDF (analysé uniquement en mémoire vive, jamais stocké).",
  },
  {
    q: "Comment fonctionne la méthode des 3 comptes ?",
    a: "Le Compte Principal reçoit tes revenus et paie les factures fixes ; le Compte Épargne héberge les provisions lissées et l'épargne libre ; la Carte Vie courante (ex. Revolut ou second compte) porte uniquement ton budget courses et sorties.",
  },
];

export default function VraiDisponibleBudgetPage() {
  return (
    <SeoGuideShell
      slug="/vrai-disponible-budget"
      breadcrumbLabel="Vrai disponible & reste à vivre"
      badge="Gestion budgétaire sans connexion bancaire · UE"
      title="Vrai disponible : pourquoi le solde de ta banque te trompe"
      lead="Voir 1 240 € sur ton compte le 6 du mois ne veut pas dire que tu peux dépenser 1 240 €. Voici la formule simple qui révèle ce qui est vraiment libre aujourd'hui, compte par compte."
      faqs={FAQS}
    >
      <section className="apple-card space-y-3 p-6">
        <h2 className="text-[20px] font-bold text-white">
          1. L&apos;illusion du solde bancaire en début de mois
        </h2>
        <p className="text-[14px] leading-relaxed text-slate-300">
          Juste après la paie, ton application bancaire affiche un solde rassurant. Mais une grande
          partie de cet argent est déjà promise : domiciliations qui tombent le 15, crédit ou loyer
          en attente, provision mensuelle pour les factures annuelles, remboursement en cours.
        </p>
        <p className="text-[14px] leading-relaxed text-slate-300">
          Si tu dépenses en te fiant uniquement au solde bancaire, tu ne découvres le dérapage que
          trop tard, en fin de mois.
        </p>
      </section>

      <section className="apple-card space-y-4 p-6">
        <h2 className="text-[20px] font-bold text-white">
          2. La formule claire du vrai disponible (en 4 lignes)
        </h2>
        <div className="space-y-2 rounded-[18px] border border-white/10 bg-black/35 p-4 text-[14px] tabular-nums">
          <div className="flex items-center justify-between text-slate-300">
            <span>Solde actuel sur tes comptes courants</span>
            <strong className="text-white">1{"\u00A0"}240,00{"\u00A0"}€</strong>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>− Factures fixes encore à passer ce mois-ci</span>
            <span className="font-semibold text-rose-400">−{"\u00A0"}280,00{"\u00A0"}€</span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>− Provisions annuelles lissées du mois</span>
            <span className="font-semibold text-amber-300">−{"\u00A0"}59,00{"\u00A0"}€</span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>− Épargne libre protégée</span>
            <span className="font-semibold text-emerald-400">−{"\u00A0"}150,00{"\u00A0"}€</span>
          </div>
          <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-[16px] font-bold">
            <span className="text-teal-300">= Vrai disponible libre aujourd&apos;hui</span>
            <span className="text-white">751,00{"\u00A0"}€</span>
          </div>
        </div>
        <p className="text-[13.5px] leading-relaxed text-slate-300">
          L&apos;avantage immédiat : le jour où une facture fixe de 150{"\u00A0"}€ est prélevée, ton
          solde bancaire baisse, mais ton{" "}
          <strong className="text-white">vrai disponible ne bouge pas d&apos;un seul euro</strong>,
          puisque la facture était déjà déduite à l&apos;avance.
        </p>
      </section>

      <section className="apple-card space-y-3 p-6">
        <h2 className="text-[20px] font-bold text-white">
          3. Compte par compte, sans mélanger tes achats et tes factures
        </h2>
        <p className="text-[14px] leading-relaxed text-slate-300">
          Ankora sépare strictement tes comptes bancaires (ex. Belfius / BNP / ING / BoursoBank pour
          les revenus et factures, Revolut / N26 pour la vie courante, et ton compte épargne en
          double poche). Tu sais toujours exactement combien il reste sur chaque carte, sans jamais
          donner tes mots de passe bancaires.
        </p>
        <p className="text-[13.5px] text-slate-300">
          Pour aller plus loin, découvre aussi comment mettre en place le{" "}
          <Link
            href="/lissage-factures-annuelles"
            className="font-semibold text-teal-300 underline-offset-2 hover:underline"
          >
            lissage de tes factures annuelles
          </Link>{" "}
          ou teste tes chiffres dans le{" "}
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
