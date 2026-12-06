import { AnkoraApp } from "@/components/AnkoraApp";
import { LandingAndAuth } from "@/components/LandingAndAuth";
import { loadBootstrapData } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialData = await loadBootstrapData();
  if (!initialData) {
    return <LandingAndAuth isAuthenticated={false} />;
  }
  return <AnkoraApp initialData={initialData} />;
}
