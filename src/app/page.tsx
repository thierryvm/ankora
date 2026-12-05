import { AnkoraApp } from "@/components/AnkoraApp";
import { loadBootstrapData } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialData = await loadBootstrapData();
  return <AnkoraApp initialData={initialData} />;
}
