import { BODY, HEADING, SECTION } from "./styles";

const FACTS = [
  {
    title: "Aucun accès à ta banque",
    text: "Ankora ne te demande jamais tes codes et ne peut faire aucun virement.",
  },
  {
    title: "Hébergé en Europe",
    text: "Tes informations sensibles sont chiffrées, sur des serveurs de l'Union européenne.",
  },
  {
    title: "Un accès bien fermé",
    text: "Tu peux te connecter avec ton visage ou ton empreinte, et ajouter une double vérification.",
  },
  {
    title: "Tu pars quand tu veux",
    text: "Tu exportes ou tu supprimes tout depuis ton profil.",
  },
];

export function LandingTrust() {
  return (
    <section id="securite" className={`${SECTION} grid gap-7 lg:grid-cols-[1fr_1.7fr] lg:gap-16`}>
      <div className="space-y-3.5">
        <h2 className={HEADING}>Tes données restent à toi</h2>
        <p className={`${BODY} text-[16px]`}>
          Ankora est un projet indépendant, conçu en Belgique. Pas de publicité, pas de crédit à
          vendre, pas de revente de données.
        </p>
      </div>
      <dl className="grid gap-x-9 gap-y-6 sm:grid-cols-2">
        {FACTS.map((fact) => (
          <div key={fact.title} className="space-y-1.5">
            <dt className="text-[17px] font-semibold text-white">{fact.title}</dt>
            <dd className={`${BODY} text-[15px]`}>{fact.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
