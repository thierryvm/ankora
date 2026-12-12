import { redirect } from "next/navigation";
import { ExpressExpenseView } from "@/components/ExpressExpenseView";
import { loadBootstrapData } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Saisie Express (3 s) — Ankora",
  description: "Raccourci mobile ultra-rapide pour encoder une dépense en 3 secondes.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ExpressPage() {
  const initialData = await loadBootstrapData();
  if (!initialData) {
    redirect("/");
  }
  return <ExpressExpenseView initialData={initialData} />;
}
