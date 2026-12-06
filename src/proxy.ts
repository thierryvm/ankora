import { NextResponse, type NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

/**
 * Protection CSRF renforcée sur toutes les routes API mutantes (Next.js 16 proxy.ts) :
 * - Bloque explicitement les requêtes cross-site (Sec-Fetch-Site)
 * - Compare Origin (ou Referer en secours) contre l'hôte réel (compatible reverse proxy Vercel)
 */
export function proxy(request: NextRequest) {
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    MUTATING_METHODS.has(request.method)
  ) {
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite === "cross-site") {
      return NextResponse.json(
        { error: "Requête cross-site refusée." },
        { status: 403 }
      );
    }

    const expectedHost = (
      request.headers.get("x-forwarded-host") ||
      request.headers.get("host") ||
      ""
    )
      .split(",")[0]
      .trim();

    const origin = request.headers.get("origin");
    const referer = request.headers.get("referer");
    const sourceUrl = origin || referer;

    if (sourceUrl && expectedHost) {
      try {
        const sourceHost = new URL(sourceUrl).host;
        if (sourceHost !== expectedHost) {
          return NextResponse.json(
            { error: "Origine de requête non autorisée." },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json({ error: "En-tête d'origine invalide." }, { status: 403 });
      }
    } else if (process.env.NODE_ENV === "production" && !sourceUrl) {
      return NextResponse.json(
        { error: "Origine de requête requise." },
        { status: 403 }
      );
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
