import { ImageResponse } from "next/og";

export const alt =
  "Ankora — Gestion budgétaire belge, lissage des factures et vrai disponible";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#06080d",
          backgroundImage:
            "radial-gradient(circle at 18% 12%, rgba(20,184,166,0.32), transparent 52%), radial-gradient(circle at 86% 88%, rgba(14,165,233,0.24), transparent 50%)",
          padding: "64px 72px",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top brand bar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <svg width="60" height="60" viewBox="0 0 64 64" fill="none">
              <defs>
                <linearGradient id="ogBg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#1de2c8" />
                  <stop offset="50%" stopColor="#0d9488" />
                  <stop offset="100%" stopColor="#083d46" />
                </linearGradient>
                <linearGradient id="ogBrass" x1="12" y1="32" x2="52" y2="44" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fae392" />
                  <stop offset="50%" stopColor="#dfa63c" />
                  <stop offset="100%" stopColor="#b87e22" />
                </linearGradient>
              </defs>
              <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#ogBg)" />
              <circle cx="32" cy="17.5" r="4.2" stroke="#ffffff" strokeWidth="3.2" />
              <path d="M32 22V49" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" />
              <path d="M23.5 29.5H40.5" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
              <path
                d="M17.2 37.2C19.1 45 24.8 49.5 32 49.5C39.2 49.5 44.9 45 46.8 37.2"
                stroke="#ffffff"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <path
                d="M11.8 40.4L16.3 32.5L22.2 37.7L17.4 38.4L11.8 40.4Z"
                fill="url(#ogBrass)"
                stroke="#fef0ba"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
              <path
                d="M52.2 40.4L47.7 32.5L41.8 37.7L46.6 38.4L52.2 40.4Z"
                fill="url(#ogBrass)"
                stroke="#fef0ba"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
              <circle cx="32" cy="17.5" r="1.55" fill="url(#ogBrass)" />
            </svg>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "30px", fontWeight: 800, letterSpacing: "-0.02em" }}>
                Ankora
              </span>
              <span style={{ fontSize: "16px", color: "#94a3b8" }}>
                Budget · Lissage · Impôts
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              borderRadius: "999px",
              border: "1px solid rgba(45, 212, 191, 0.35)",
              backgroundColor: "rgba(20, 184, 166, 0.14)",
              padding: "10px 22px",
              fontSize: "18px",
              fontWeight: 600,
              color: "#5eead4",
            }}
          >
            ankora.be · Gratuit & Privé
          </div>
        </div>

        {/* Center headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "1020px" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            <span>Ta banque montre le passé.</span>
            <span style={{ color: "#2dd4bf" }}>Ankora révèle ce qui est déjà engagé.</span>
          </div>
          <div style={{ display: "flex", fontSize: "23px", lineHeight: 1.4, color: "#cbd5e1" }}>
            Disponible réel compte par compte, lissage des grosses factures annuelles, plan SPF
            Finances et préparation Tax-on-web — sans jamais connecter ta banque.
          </div>
        </div>

        {/* Bottom feature pills */}
        <div style={{ display: "flex", gap: "16px" }}>
          {[
            "Disponible réel du jour",
            "Lissage annuel & Alerte J-30",
            "SPF & Tax-on-web 2026",
            "Hébergé UE · 0 pub",
          ].map((pill) => (
            <div
              key={pill}
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: "14px",
                border: "1px solid rgba(255,255,255,0.14)",
                backgroundColor: "rgba(255,255,255,0.06)",
                padding: "12px 20px",
                fontSize: "17px",
                fontWeight: 600,
                color: "#e2e8f0",
              }}
            >
              {pill}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
