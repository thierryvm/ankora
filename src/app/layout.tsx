import type { Metadata, Viewport } from "next";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ankora — Gestion budgétaire",
  description:
    "Application mobile-first de gestion budgétaire : multi-comptes, lissage des factures annuelles, engagements SPF Finances et suivi fiscal belge.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Ankora",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#050608",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" data-theme="dark">
      <body className="ankora-ambient min-h-dvh antialiased selection:bg-teal-500/30">
        {children}
        <CookieConsentBanner />
      </body>
    </html>
  );
}
