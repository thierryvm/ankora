import Link from "next/link";
import { AnkoraLogoMark } from "../AnkoraLogo";
import { CONTAINER, SECONDARY_BUTTON } from "./styles";

const LINKS = [
  { href: "#comment", label: "Comment ça marche" },
  { href: "#simulateur", label: "Simulateur" },
  { href: "#faq", label: "Questions" },
];

interface LandingHeaderProps {
  isAuthenticated: boolean;
  onLogin: () => void;
}

export function LandingHeader({ isAuthenticated, onLogin }: LandingHeaderProps) {
  const action = `${SECONDARY_BUTTON} min-h-11 shrink-0 px-[18px] text-[15px]`;
  return (
    <header className="safe-pt relative">
      <div className={`${CONTAINER} flex items-center justify-between gap-4 py-4`}>
        <a
          href="#top"
          className="flex min-h-11 items-center gap-2.5 text-[20px] font-bold tracking-tight text-white"
        >
          <AnkoraLogoMark className="h-9 w-9 shrink-0" />
          Ankora
        </a>
        <nav aria-label="Navigation principale" className="hidden gap-7 text-[15px] md:flex">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="flex min-h-11 items-center text-slate-300 transition hover:text-teal-300"
            >
              {link.label}
            </a>
          ))}
        </nav>
        {isAuthenticated ? (
          <Link href="/" className={action}>
            Ouvrir mon application
          </Link>
        ) : (
          <button type="button" onClick={onLogin} className={action}>
            Se connecter
          </button>
        )}
      </div>
    </header>
  );
}
