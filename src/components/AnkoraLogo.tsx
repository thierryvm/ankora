import { useId } from "react";

interface AnkoraLogoMarkProps {
  className?: string;
}

/**
 * Emblème vectoriel sur-mesure Ankora V2 :
 * Monogramme géométrique mêlant le « A » d'Ankora, une ancre de stabilité maritime
 * et une courbe ascendante de clarté budgétaire, serti dans une icône verre/émeraude.
 */
export function AnkoraLogoMark({ className = "h-9 w-9" }: AnkoraLogoMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `ank-bg-${uid}`;
  const glowId = `ank-glow-${uid}`;
  const sheenId = `ank-sheen-${uid}`;
  const metalId = `ank-metal-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1de2c8" />
          <stop offset="48%" stopColor="#0d9488" />
          <stop offset="100%" stopColor="#083d46" />
        </linearGradient>
        <radialGradient id={glowId} cx="28%" cy="18%" r="65%">
          <stop offset="0%" stopColor="#99f6e4" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#0d9488" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={sheenId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={metalId} x1="32" y1="11" x2="32" y2="53" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ccfbf1" />
        </linearGradient>
      </defs>

      {/* Fond squircle style icône fintech Apple/iOS */}
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${glowId})`} />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke={`url(#${sheenId})`}
        strokeWidth="1.5"
      />

      {/* Anneau supérieur (boussole / œil d'ancre) */}
      <circle cx="32" cy="17.5" r="4.2" stroke={`url(#${metalId})`} strokeWidth="3.2" />

      {/* Fût central & traverse géométrique en A stylisé */}
      <path
        d="M32 22V49"
        stroke={`url(#${metalId})`}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M23.5 29.5H40.5"
        stroke={`url(#${metalId})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Bras d'ancre en croissant fluide (stabilité + courbe de sérénité) */}
      <path
        d="M16.5 36.5C18.2 44.8 24.4 49.5 32 49.5C39.6 49.5 45.8 44.8 47.5 36.5"
        stroke={`url(#${metalId})`}
        strokeWidth="3.8"
        strokeLinecap="round"
      />

      {/* Pointes d'ancre affûtées */}
      <path
        d="M14.2 39.2L16.7 35.4L20.4 37.8"
        stroke={`url(#${metalId})`}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M49.8 39.2L47.3 35.4L43.6 37.8"
        stroke={`url(#${metalId})`}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Étincelle subtile de précision au sommet */}
      <circle cx="32" cy="17.5" r="1.3" fill="#ffffff" />
    </svg>
  );
}
