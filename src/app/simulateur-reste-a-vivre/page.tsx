import Link from "next/link";
import { SeoGuideShell } from "@/components/SeoGuideShell";
import { PublicBudgetSimulator } from "@/components/PublicBudgetSimulator";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Simulateur reste à vivre gratuit & règle 50/30/20",
  description:
    "Calcule gratuitement ton vrai reste à vivre par mois et par jour avec lissage annuel et plancher vie courante protégé — sans inscription ni banque.",
  path: "/simulateur-reste-a-vivre",
  type: "article",
});

const FAQS = [
  {
    q: "Mes chiffres saisis dans ce simulateur sont-ils envoyés sur un serveur ?",
    a: "Non. Le calcul s'exécute à 100 % en local dans ton navigateur, sans création de compte et sans enregistrement.",
  },
  {
    q: "À quoi sert le plancher vie courante ?",
    a: "Beaucoup de budgets recommandent d'épargner 20 % aveuglément. Le plancher protège un montant minimum mensuel pour vivre (ex. 600 €) : si tes charges sont élevées, l'épargne est plafonnée automatiquement au lieu de t'asphyxier.",
  },
  {
    q: "Comment fonctionne la règle 50/30/20 avec le lissage annuel ?",
    a: "Les 50 % couvrent tes factures fixes mensuelles ET ton lissage annuel (provisions) ; les 30 % représentent ton reste à vivre quotidien ; les 20 % visent ton épargne libre et tes projets.",
  },
];

export default function SimulateurResteAVivrePage() {
  return (
    <SeoGuideShell
      slug="/simulateur-reste-a-vivre"
      breadcrumbLabel="Simulateur reste à vivre 50/30/20"
      badge="Outil gratuit · Sans inscription · Calcul local"
      title="Simulateur gratuit de reste à vivre & règle 50/30/20"
      lead="Saisis tes revenus nets, tes factures fixes et tes grosses dépenses annuelles pour connaître immédiatement ton vrai reste à vivre par mois, par jour et ton virement conseillé vers l'épargne."
      faqs={FAQS}
    >
      <PublicBudgetSimulator />

      <section className="apple-card space-y-3 p-6">
        <h2 className="text-[20px] font-bold text-white">
          Comment lire le résultat du simulateur ?
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-[14px] text-slate-300">
          <li>
            <strong className="text-white">1. Compte Principal (Fixes)</strong> : le montant à
            laisser intact pour toutes tes domiciliations et factures mensuelles.
          </li>
          <li>
            <strong className="text-teal-300">2. Épargne &amp; Lissage</strong> : le virement
            mensuel qui combine tes provisions pour factures annuelles et ton épargne libre.
          </li>
          <li>
            <strong className="text-sky-300">3. Reste à vivre (par mois et par jour)</strong> : ce
            que tu peux réellement dépenser pour les courses, le carburant et le quotidien, sans
            culpabiliser.
          </li>
        </ul>
        <p className="pt-1 text-[13.5px] text-slate-300">
          Besoin de comprendre la méthode en détail ? Lis nos guides sur le{" "}
          <Link
            href="/vrai-disponible-budget"
            className="font-semibold text-teal-300 underline-offset-2 hover:underline"
          >
            calcul du vrai disponible
          </Link>{" "}
          et le{" "}
          <Link
            href="/lissage-factures-annuelles"
            className="font-semibold text-teal-300 underline-offset-2 hover:underline"
          >
            lissage des factures annuelles
          </Link>
          .
        </p>
      </section>
    </SeoGuideShell>
  );
}
