import { cookies } from "next/headers";
import { AnkoraApp } from "@/components/AnkoraApp";
import { LandingAndAuth } from "@/components/LandingAndAuth";
import { StructuredData } from "@/components/StructuredData";
import { loadBootstrapData } from "@/lib/db";
import { verify2faChallengeToken } from "@/lib/totp";

export const dynamic = "force-dynamic";

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  google_cancelled: "Connexion Google annulée. Vous pouvez réessayer à tout moment.",
  google_session_expired: "La session Google a expiré. Cliquez à nouveau sur Continuer avec Google.",
  google_exchange_failed: "Impossible de finaliser la connexion Google. Veuillez réessayer.",
  google_email_unverified: "Votre adresse e-mail Google doit être vérifiée pour accéder à Ankora.",
  google_unavailable: "La connexion Google n'est pas configurée sur cet environnement local.",
  service_unavailable: "Service temporairement indisponible. Réessayez dans quelques instants.",
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string; pending_2fa?: string }>;
}) {
  const initialData = await loadBootstrapData();
  if (!initialData) {
    const params = await searchParams;
    const googleEnabled = Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

    const authErrorKey = typeof params?.auth_error === "string" ? params.auth_error : null;
    const initialAuthError = authErrorKey
      ? GOOGLE_ERROR_MESSAGES[authErrorKey] ?? "Erreur de connexion. Veuillez réessayer."
      : null;

    let initialPending2fa: { challengeToken: string; email: string } | null = null;
    if (params?.pending_2fa === "1") {
      const cookieStore = await cookies();
      const rawToken = cookieStore.get("ankora_2fa_pending")?.value;
      if (rawToken) {
        const verified = verify2faChallengeToken(rawToken);
        if (verified) {
          initialPending2fa = { challengeToken: rawToken, email: verified.email };
        }
      }
    }

    return (
      <>
        <StructuredData />
        <LandingAndAuth
          isAuthenticated={false}
          googleEnabled={googleEnabled}
          defaultOpenAuth={initialPending2fa || initialAuthError ? "login" : null}
          initialAuthError={initialAuthError}
          initialPending2fa={initialPending2fa}
        />
      </>
    );
  }
  return <AnkoraApp initialData={initialData} />;
}
