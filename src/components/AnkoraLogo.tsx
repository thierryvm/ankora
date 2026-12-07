import { useId } from "react";

interface AnkoraLogoMarkProps {
  className?: string;
}

/**
 * Emblème vectoriel sur-mesure Ankora V2 :
 * Ancre blanche sertie sur fond verre/émeraude avec pointes d'ancre (flèches)
 * et rivet supérieur en laiton brossé.
 */
export function AnkoraLogoMark({ className = "h-9 w-9" }: AnkoraLogoMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `ank-bg-${uid}`;
  const glowId = `ank-glow-${uid}`;
  const sheenId = `ank-sheen-${uid}`;
  const metalId = `ank-metal-${uid}`;
  const brassId = `ank-brass-${uid}`;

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
        {/* Dégradé laiton brossé chaud pour les pointes / flèches de l'ancre */}
        <linearGradient id={brassId} x1="12" y1="32" x2="52" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fae392" />
          <stop offset="50%" stopColor="#dfa63c" />
          <stop offset="100%" stopColor="#b87e22" />
        </linearGradient>
      </defs>

      {/* Fond squircle émeraude style icône fintech Apple/iOS */}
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

      {/* Anneau supérieur (œil d'ancre) */}
      <circle cx="32" cy="17.5" r="4.2" stroke={`url(#${metalId})`} strokeWidth="3.2" />

      {/* Fût central & traverse */}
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

      {/* Bras d'ancre en croissant fluide */}
      <path
        d="M17.2 37.2C19.1 45 24.8 49.5 32 49.5C39.2 49.5 44.9 45 46.8 37.2"
        stroke={`url(#${metalId})`}
        strokeWidth="3.8"
        strokeLinecap="round"
      />

      {/* Pointes / flèches de l'ancre en laiton brossé (nettement visibles même en petit format) */}
      <path
        d="M11.8 40.4L16.3 32.5L22.2 37.7L17.4 38.4L11.8 40.4Z"
        fill={`url(#${brassId})`}
        stroke="#fef0ba"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path
        d="M52.2 40.4L47.7 32.5L41.8 37.7L46.6 38.4L52.2 40.4Z"
        fill={`url(#${brassId})`}
        stroke="#fef0ba"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />

      {/* Rivet central laiton dans l'anneau */}
      <circle cx="32" cy="17.5" r="1.55" fill={`url(#${brassId})`} />
    </svg>
  );
}
