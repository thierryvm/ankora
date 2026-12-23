import Link from "next/link";
import { SECTION } from "./styles";

const GUIDES = [
  { href: "/vrai-disponible-budget", label: "Calculer son vrai disponible" },
  { href: "/lissage-factures-annuelles", label: "Lisser ses factures annuelles" },
  { href: "/simulateur-reste-a-vivre", label: "Simuler son reste à vivre" },
  { href: "/budget-spf-finances-tax-on-web", label: "Budget et impôts en Belgique" },
];

export function LandingGuides() {
  return (
    <section id="guides" className={`${SECTION} space-y-3.5`}>
      <h2 className="text-[22px] font-bold tracking-tight text-white sm:text-[28px]">
        Pour aller plus loin
      </h2>
      <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
        {GUIDES.map((guide) => (
          <Link
            key={guide.href}
            href={guide.href}
            className="flex min-h-12 items-center border-b border-white/10 text-[16px] text-teal-300 transition hover:text-white"
          >
            {guide.label}
          </Link>
        ))}
      </div>
    </section>
  );
}
