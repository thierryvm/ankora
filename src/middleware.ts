import { NextResponse, type NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

/**
 * Protection CSRF sur toutes les routes API qui modifient des données :
 * si l'en-tête Origin est présent (tous les navigateurs modernes), il doit correspondre au Host courant.
 */
export function middleware(request: NextRequest) {
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    MUTATING_METHODS.has(request.method)
  ) {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return NextResponse.json(
            { error: "Origine de requête non autorisée." },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json({ error: "En-tête Origin invalide." }, { status: 403 });
      }
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
