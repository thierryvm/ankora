import { NextResponse, type NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

const PUBLIC_WELL_KNOWN_PATHS = new Set([
  "/.well-known/security.txt",
]);

const BLOCKED_PATH_PREFIXES = [
  "/.git",
  "/.env",
  "/.npmrc",
  "/.yarnrc.yml",
  "/package.json",
  "/package-lock.json",
  "/pnpm-lock.yaml",
  "/yarn.lock",
  "/docker-compose.yml",
];

/**
 * Défense périmétrique & protection CSRF renforcée (Next.js 16 proxy.ts) :
 * 1) Bloque explicitement les fichiers cachés, métadonnées Git et lockfiles (404)
 * 2) Bloque les requêtes API mutantes cross-site (Sec-Fetch-Site + Origin/Host)
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    (pathname.startsWith("/.") && !PUBLIC_WELL_KNOWN_PATHS.has(pathname)) ||
    BLOCKED_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return new NextResponse(null, { status: 404 });
  }

  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(request.method)) {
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
  matcher: [
    "/api/:path*",
    "/.git/:path*",
    "/.env",
    "/.env.:path*",
    "/.npmrc",
    "/.yarnrc.yml",
    "/package.json",
    "/package-lock.json",
    "/pnpm-lock.yaml",
    "/yarn.lock",
    "/docker-compose.yml",
  ],
};
