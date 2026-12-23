"use client";

import Image from "next/image";
import type { PointerEvent } from "react";
import billsScreen from "@/assets/landing/bills.webp";
import importScreen from "@/assets/landing/import.webp";
import smoothingScreen from "@/assets/landing/smoothing.webp";
import { BODY, HEADING, SECTION } from "./styles";

const BENEFITS = [
  {
    title: "Ton vrai disponible",
    text: "Chaque facture à venir est déjà retirée de ton solde. Tu la coches quand elle est passée, et tu sais où tu en es.",
    image: billsScreen,
    alt: "Factures du mois : Internet est cochée comme payée, l'électricité et le loyer restent à payer",
  },
  {
    title: "Plus de facture annuelle surprise",
    text: "L'assurance de 540 € devient 45 € à mettre de côté chaque mois. Le jour venu, l'argent est là.",
    image: smoothingScreen,
    alt: "Assurance auto de 540 € par an, mise de côté à raison de 45 € par mois",
  },
  {
    title: "Tes relevés, si tu veux gagner du temps",
    text: "Dépose un fichier CSV ou PDF et vérifie les lignes avant de les ajouter. Testé avec Belfius ; avec une autre banque, relis bien le résultat.",
    image: importScreen,
    alt: "Relevé CSV analysé : quatre opérations à vérifier avant de les ajouter",
  },
];

/** The light on a card follows the pointer. */
function lightUp(event: PointerEvent<HTMLElement>) {
  const card = event.currentTarget;
  const box = card.getBoundingClientRect();
  card.style.setProperty("--x", `${event.clientX - box.left}px`);
  card.style.setProperty("--y", `${event.clientY - box.top}px`);
}

export function LandingBenefits() {
  return (
    <section className={`${SECTION} space-y-8`}>
      <h2 className={HEADING}>Ce que tu y gagnes</h2>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {BENEFITS.map((benefit) => (
          <article
            key={benefit.title}
            data-reveal=""
            onPointerMove={lightUp}
            className="landing-card flex flex-col overflow-hidden rounded-[26px] border border-white/[0.09] bg-[#13161e]"
          >
            <div className="flex grow flex-col gap-2 px-6 pb-[22px] pt-[26px]">
              <h3 className="text-[20px] font-bold leading-tight tracking-tight text-white">
                {benefit.title}
              </h3>
              <p className={`${BODY} text-[15px]`}>{benefit.text}</p>
            </div>
            <div className="px-3.5">
              <Image
                src={benefit.image}
                alt={benefit.alt}
                width={358}
                height={336}
                unoptimized
                className="block h-auto w-full rounded-t-[18px]"
              />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
