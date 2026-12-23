"use client";

import Link from "next/link";
import { CONTAINER } from "./styles";

const LINK = "flex min-h-11 items-center transition hover:text-teal-300";

export function LandingFooter() {
  return (
    <footer className={`${CONTAINER} mt-16 pb-8 md:mt-24`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-white/10 pt-[18px] text-[14px] text-[#a8adb8]">
        <span>Ankora, conçu en Belgique</span>
        <nav aria-label="Informations légales" className="flex flex-wrap gap-x-[22px]">
          <Link href="/confidentialite" className={LINK}>
            Confidentialité
          </Link>
          <Link href="/cookies" className={LINK}>
            Cookies
          </Link>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("ankora:open-cookie-banner"))}
            className={LINK}
          >
            Préférences cookies
          </button>
          <Link href="/mentions-legales" className={LINK}>
            Mentions légales
          </Link>
          <Link href="/mentions-legales#contact" className={LINK}>
            Contact
          </Link>
        </nav>
      </div>
      <p className="mt-3 max-w-[90ch] text-[13px] leading-relaxed text-[#9ba0ac]">
        Ankora est un outil personnel d&apos;organisation budgétaire, fourni à titre indicatif. Il ne
        donne aucun conseil financier, bancaire ou fiscal. Vérifie toujours tes soldes réels auprès
        de ta banque.
      </p>
    </footer>
  );
}
