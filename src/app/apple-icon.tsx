import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

/**
 * Icône PNG 180×180 dédiée iOS (apple-touch-icon) pour l'écran d'accueil iPhone/iPad.
 * Reprend l'ancre blanche sur fond émeraude avec pointes / flèches en laiton brossé.
 */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(145deg, #1de2c8 0%, #0d9488 52%, #083d46 100%)",
        }}
      >
        <svg width="136" height="136" viewBox="0 0 64 64" fill="none">
          <defs>
            <linearGradient id="appleBrass" x1="12" y1="32" x2="52" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fae392" />
              <stop offset="50%" stopColor="#dfa63c" />
              <stop offset="100%" stopColor="#b87e22" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="17.5" r="4.2" stroke="#ffffff" strokeWidth="3.4" />
          <path d="M32 22V49" stroke="#ffffff" strokeWidth="3.8" strokeLinecap="round" />
          <path d="M23.5 29.5H40.5" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" />
          <path
            d="M17.2 37.2C19.1 45 24.8 49.5 32 49.5C39.2 49.5 44.9 45 46.8 37.2"
            stroke="#ffffff"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M11.8 40.4L16.3 32.5L22.2 37.7L17.4 38.4L11.8 40.4Z"
            fill="url(#appleBrass)"
            stroke="#fef0ba"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <path
            d="M52.2 40.4L47.7 32.5L41.8 37.7L46.6 38.4L52.2 40.4Z"
            fill="url(#appleBrass)"
            stroke="#fef0ba"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="17.5" r="1.6" fill="url(#appleBrass)" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
