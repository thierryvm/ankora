import { BODY, HEADING, SECTION } from "./styles";

const STEPS = [
  {
    title: "Note tes comptes",
    text: "Tu donnes un nom et le solde du jour à chaque compte. Toutes les banques conviennent, puisque rien n'est relié.",
  },
  {
    title: "Ajoute tes factures",
    text: "Loyer, énergie, assurance, taxe : tu les encodes une fois, avec leur date. Elles reviennent toutes seules.",
  },
  {
    title: "Regarde ce qui reste",
    text: "Ankora fait la soustraction. Quand une facture est passée, tu la coches et le reste se met à jour.",
  },
];

export function LandingSteps() {
  return (
    <section id="comment" className={`${SECTION} relative space-y-8`}>
      <h2 data-reveal="" className={HEADING}>
        Comment ça marche
      </h2>
      <ol className="grid gap-7 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            data-reveal=""
            className="flex flex-col gap-2 border-t border-white/15 pt-[18px]"
          >
            <span className="text-[15px] font-bold text-teal-300">{index + 1}</span>
            <h3 className="text-[19px] font-bold tracking-tight text-white">{step.title}</h3>
            <p className={`${BODY} text-[15px]`}>{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
