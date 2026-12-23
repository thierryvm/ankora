import Image from "next/image";
import type { ReactNode } from "react";
import homeScreen from "@/assets/landing/home.webp";
import { SITE_DEFINITION } from "@/lib/seo";
import { BODY, CONTAINER, SECONDARY_BUTTON } from "./styles";

export function LandingHero({ action }: { action: ReactNode }) {
  return (
    <section
      className={`${CONTAINER} grid items-start gap-12 pt-7 md:pt-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16 lg:pt-16`}
    >
      <div className="flex flex-col gap-[22px] lg:pt-12">
        <p
          data-testid="definition"
          className="max-w-[30em] text-pretty text-[19px] leading-snug text-[#c4c8d1] sm:text-[22px]"
        >
          <strong className="font-semibold text-teal-300">{SITE_DEFINITION.what}</strong>
          {SITE_DEFINITION.benefit}
        </p>
        <h1 className="text-[36px] font-extrabold leading-[1.04] tracking-[-0.035em] text-white sm:text-[48px] lg:text-[60px]">
          Ta banque montre le passé.{" "}
          <span className="ankora-title-gradient">Ankora révèle ce qui est déjà engagé.</span>
        </h1>
        <p className="max-w-[34em] text-pretty text-[18px] leading-relaxed text-[#c4c8d1]">
          Tu notes tes comptes et tes factures. Ankora retire ce qui doit encore sortir ce mois-ci
          et met de côté la part des grosses factures de l&apos;année.
        </p>
        <div className="flex flex-wrap gap-3">
          {action}
          <a href="#simulateur" className={`${SECONDARY_BUTTON} min-h-[50px] px-6 text-[16px]`}>
            Essayer le simulateur
          </a>
        </div>
        <p className={`${BODY} text-[14px]`}>
          Gratuit, sans carte bancaire et sans connexion à ta banque.
        </p>
      </div>

      <figure className="flex flex-col items-center gap-3.5">
        <div className="landing-phone w-[min(320px,82vw)]">
          <Image
            src={homeScreen}
            alt="Écran d'accueil d'Ankora : 1 210 € de disponible réel, soit 2 100 € de solde moins 890 € de factures à venir"
            width={390}
            height={640}
            unoptimized
            priority
            className="block h-auto w-full rounded-t-[40px]"
          />
        </div>
        <figcaption className="text-center text-[13px] text-[#9ba0ac]">
          Vraies captures de l&apos;application, montants d&apos;exemple.
        </figcaption>
      </figure>
    </section>
  );
}
