import Link from "next/link";
import { Anchor, ArrowRight } from "lucide-react";

export default function NotFound() {
  return (
    <main className="ankora-ambient flex min-h-dvh flex-col items-center justify-center px-4 text-center text-[var(--text-primary)]">
      <div className="apple-card w-full max-w-md space-y-4 p-8">
        <span className="apple-btn-primary mx-auto flex h-12 w-12 items-center justify-center rounded-[16px]">
          <Anchor className="h-6 w-6" />
        </span>
        <p className="text-[12px] font-semibold uppercase tracking-widest text-[var(--brand-strong)]">
          Ankora V2
        </p>
        <h1 className="text-[24px] font-bold tracking-tight">Cette adresse a changé</h1>
        <p className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
          Ton espace Ankora V2 est désormais accessible directement à l&apos;accueil sur{" "}
          <strong className="text-[var(--text-primary)]">ankora.be</strong>.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold"
          >
            Ouvrir Ankora <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </main>
  );
}
