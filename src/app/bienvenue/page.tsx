import type { Metadata } from "next";
import { LandingAndAuth } from "@/components/LandingAndAuth";
import { StructuredData } from "@/components/StructuredData";
import { getAuthenticatedUser } from "@/lib/db";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
};

export default async function BienvenuePage() {
  const user = await getAuthenticatedUser();
  const googleEnabled = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  return (
    <>
      <StructuredData />
      <LandingAndAuth isAuthenticated={Boolean(user)} googleEnabled={googleEnabled} />
    </>
  );
}
