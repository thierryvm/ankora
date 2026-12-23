import Link from "next/link";
import { SeoGuideShell } from "@/components/SeoGuideShell";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Lissage des factures annuelles : méthode simple anti-imprévus",
  description:
    "Apprends à lisser tes factures annuelles (assurance auto, eau, taxe de circulation, entretien) mois par mois avec la méthode de la double poche d'épargne.",
  path: "/lissage-factures-annuelles",
  type: "article",
});

const EXAMPLES = [
  { label: "Assurance auto annuelle", freq: "1× / an", total: "600\u00A0€", monthly: "50\u00A0€ / mois" },
  { label: "Décompte d'eau (SWDE / Vivaqua…)", freq: "Trimestriel", total: "180\u00A0€", monthly: "60\u00A0€ / mois" },
  { label: "Taxe de circulation / communale", freq: "1× / an", total: "240\u00A0€", monthly: "20\u00A0€ / mois" },
  { label: "Entretien chaudière / voiture", freq: "1× / an", total: "360\u00A0€", monthly: "30\u00A0€ / mois" },
];

const FAQS = [
  {
    q: "Qu'est-ce que le lissage de factures annuelles ?",
    a: "Le lissage consiste à diviser chaque facture trimestrielle, semestrielle ou annuelle (assurance, eau, taxe, entretien) en une petite provision mensuelle mise de côté à l'avance. Quand l'échéance arrive, la somme t'attend déjà sur ton compte épargne.",
  },
  {
    q: "Dois-je ouvrir un compte bancaire spécial pour mes provisions ?",
    a: "Non. Dans Ankora, ton compte épargne fonctionne en « double poche » : l'application sépare visuellement l'argent réservé à tes factures annuelles lissées de ta vraie épargne libre, sans ouvrir de compte supplémentaire.",
  },
  {
    q: "Que se passe-t-il quand la grosse facture tombe ?",
    a: "Ankora t'envoie un rappel 30 jours avant l'échéance. Tu rapatries la provision de ton épargne vers ton compte principal en un clic : ton budget du mois et ton vrai disponible ne subissent aucun choc.",
  },
];

export default function LissageFacturesPage() {
  return (
    <SeoGuideShell
      slug="/lissage-factures-annuelles"
      breadcrumbLabel="Lissage des factures annuelles"
      badge="Méthode budgétaire · Belgique, France, Luxembourg"
      title="Lissage des factures annuelles : fini les mois qui font mal"
      lead="Assurance auto, décompte d'eau, taxe de circulation, poubelles ou entretien : ces factures ne sont pas des imprévus, juste des dépenses irrégulières. Voici comment les lisser sur 12 mois sans tableur."
      faqs={FAQS}
    >
      <section className="apple-card space-y-3 p-6">
        <h2 className="text-[20px] font-bold text-white">
          1. Pourquoi un budget mensuel classique craque 3 ou 4 fois par an
        </h2>
        <p className="text-[14px] leading-relaxed text-slate-300">
          La plupart des gens équilibrent bien leurs charges mensuelles (loyer, électricité,
          internet, téléphone), mais subissent brutalement les factures qui tombent une à quatre
          fois par an. Résultat : on pioche dans son épargne, on a l&apos;impression de ne jamais
          avancer, ou on finit le mois dans le rouge alors que le revenu annuel couvrait pourtant
          tout.
        </p>
        <p className="text-[14px] leading-relaxed text-slate-300">
          La solution est simple :{" "}
          <strong className="text-white">
            transformer chaque grosse échéance en charge mensuelle prévisible
          </strong>
          .
        </p>
      </section>

      <section className="apple-card space-y-4 p-6">
        <h2 className="text-[20px] font-bold text-white">
          2. Exemple concret de lissage sur 4 factures courantes
        </h2>
        <div className="overflow-x-auto rounded-[16px] border border-white/10">
          <table className="w-full text-left text-[13px] tabular-nums">
            <thead className="bg-white/[0.04] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Facture</th>
                <th className="px-4 py-2.5">Rythme</th>
                <th className="px-4 py-2.5">Montant</th>
                <th className="px-4 py-2.5 text-right">Provision lissée</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] text-slate-300">
              {EXAMPLES.map((row) => (
                <tr key={row.label}>
                  <td className="px-4 py-2.5 font-medium text-white">{row.label}</td>
                  <td className="px-4 py-2.5">{row.freq}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{row.total}</td>
                  <td className="px-4 py-2.5 text-right font-bold whitespace-nowrap text-teal-300">
                    {row.monthly}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[13.5px] leading-relaxed text-slate-300">
          Au lieu d&apos;encaisser des pics de 240{"\u00A0"}€ ou 600{"\u00A0"}€ certains mois, tu
          vires simplement une somme constante chaque début de mois vers ton compte épargne. Tes
          provisions s&apos;accumulent automatiquement jusqu&apos;à la date d&apos;échéance.
        </p>
      </section>

      <section className="apple-card space-y-3 p-6">
        <h2 className="text-[20px] font-bold text-white">
          3. La règle d&apos;or : la double poche sur ton compte épargne
        </h2>
        <p className="text-[14px] leading-relaxed text-slate-300">
          L&apos;argent mis de côté pour ta facture d&apos;eau ou ton assurance{" "}
          <strong className="text-white">n&apos;est pas de la vraie épargne</strong> : il est déjà
          promis. Dans Ankora, ton compte épargne sépare toujours deux poches claires :
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-[14px] text-slate-300">
          <li>
            <strong className="text-teal-300">Provisions lissées (réservées)</strong> : dédiées à
            tes factures à venir, avec jauge de progression par facture et alerte 30 jours avant.
          </li>
          <li>
            <strong className="text-emerald-300">Épargne libre &amp; projets</strong> : l&apos;argent
            qui t&apos;appartient vraiment (fonds d&apos;urgence, vacances, voiture, coups durs).
          </li>
        </ul>
        <p className="pt-1 text-[13.5px] text-slate-300">
          Tu peux tester l&apos;effet du lissage sur ton propre budget dès maintenant dans notre{" "}
          <Link
            href="/simulateur-reste-a-vivre"
            className="font-semibold text-teal-300 underline-offset-2 hover:underline"
          >
            simulateur gratuit de reste à vivre
          </Link>
          .
        </p>
      </section>
    </SeoGuideShell>
  );
}
