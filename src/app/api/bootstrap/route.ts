import { NextResponse } from "next/server";
import { loadBootstrapData, requireApiUser } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const data = await loadBootstrapData(auth.user.id);
  if (!data) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  return NextResponse.json(data);
}
