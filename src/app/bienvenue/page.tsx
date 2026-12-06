import { LandingAndAuth } from "@/components/LandingAndAuth";
import { getAuthenticatedUser } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Ankora — Vois ce qui est déjà engagé",
  description:
    "Ta banque montre ce qui s'est passé. Ankora montre ce qui est déjà engagé : factures fixes, provisions lissées, plans SPF Finances et vrai disponible par compte.",
};

export default async function BienvenuePage() {
  const user = await getAuthenticatedUser();
  return <LandingAndAuth isAuthenticated={Boolean(user)} />;
}
