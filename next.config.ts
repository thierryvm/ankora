import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "worker-src 'self'",
      "manifest-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "upgrade-insecure-requests",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  serverExternalPackages: ["libheif-js", "jpeg-js", "unpdf"],
  async redirects() {
    return [
      // Former public address: one site must have one address in search engines (HTTP 308)
      {
        source: "/:path*",
        has: [{ type: "host", value: "ankora-chi.vercel.app" }],
        destination: "https://ankora.be/:path*",
        permanent: true,
      },
      // Anciennes routes multilingues V1 → racine unifiée en français (HTTP 301)
      { source: "/en", destination: "/", statusCode: 301 },
      { source: "/en/:path*", destination: "/", statusCode: 301 },
      { source: "/nl-BE", destination: "/", statusCode: 301 },
      { source: "/nl-BE/:path*", destination: "/", statusCode: 301 },
      { source: "/nl", destination: "/", statusCode: 301 },
      { source: "/nl/:path*", destination: "/", statusCode: 301 },
      { source: "/de-BE", destination: "/", statusCode: 301 },
      { source: "/de-BE/:path*", destination: "/", statusCode: 301 },
      { source: "/de", destination: "/", statusCode: 301 },
      { source: "/de/:path*", destination: "/", statusCode: 301 },
      { source: "/fr", destination: "/", statusCode: 301 },
      { source: "/fr/:path*", destination: "/", statusCode: 301 },
      { source: "/fr-BE", destination: "/", statusCode: 301 },
      { source: "/fr-BE/:path*", destination: "/", statusCode: 301 },
      // Ancienne architecture /app/* & /glossaire/* V1 → racine (HTTP 301)
      { source: "/app", destination: "/", statusCode: 301 },
      { source: "/app/:path*", destination: "/", statusCode: 301 },
      { source: "/glossaire", destination: "/", statusCode: 301 },
      { source: "/glossaire/:path*", destination: "/", statusCode: 301 },
      // Anciennes routes d'authentification V1 → racine (HTTP 301)
      { source: "/login", destination: "/", statusCode: 301 },
      { source: "/signin", destination: "/", statusCode: 301 },
      { source: "/signup", destination: "/", statusCode: 301 },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.json",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
