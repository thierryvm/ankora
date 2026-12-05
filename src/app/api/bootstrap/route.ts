import { NextResponse } from "next/server";
import { loadBootstrapData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await loadBootstrapData();
  return NextResponse.json(data);
}
