import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Endpoint léger de supervision (uptime / santé PostgreSQL) sans fuite de données ni de secrets.
 */
export async function GET() {
  const started = Date.now();
  try {
    await getPool().query("SELECT 1");
    return NextResponse.json(
      {
        ok: true,
        service: "ankora",
        db: "connected",
        latencyMs: Date.now() - started,
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        service: "ankora",
        db: "unavailable",
        latencyMs: Date.now() - started,
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
