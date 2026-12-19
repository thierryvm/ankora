import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

const PUBLIC_ALLOW = [
  "/",
  "/vrai-disponible-budget",
  "/lissage-factures-annuelles",
  "/simulateur-reste-a-vivre",
  "/budget-spf-finances-tax-on-web",
  "/confidentialite",
  "/cookies",
  "/mentions-legales",
  "/llms.txt",
];

const PRIVATE_DISALLOW = ["/api/", "/auth/"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: ["OAI-SearchBot", "PerplexityBot", "Claude-SearchBot", "Google-Extended"],
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
