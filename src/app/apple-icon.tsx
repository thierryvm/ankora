import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

/**
 * Icône PNG 180×180 dédiée iOS (apple-touch-icon) pour l'écran d'accueil iPhone/iPad.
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
        <svg width="132" height="132" viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="17.5" r="4.2" stroke="#ffffff" strokeWidth="3.4" />
          <path d="M32 22V49" stroke="#ffffff" strokeWidth="3.8" strokeLinecap="round" />
          <path d="M23.5 29.5H40.5" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" />
          <path
            d="M16.5 36.5C18.2 44.8 24.4 49.5 32 49.5C39.6 49.5 45.8 44.8 47.5 36.5"
            stroke="#ffffff"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M14.2 39.2L16.7 35.4L20.4 37.8"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M49.8 39.2L47.3 35.4L43.6 37.8"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="17.5" r="1.4" fill="#ffffff" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
