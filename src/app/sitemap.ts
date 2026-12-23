import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

// Real date of the last content change: update it with the page, or search engines stop trusting it.
const HOME_UPDATED = "2026-12-23";
const GUIDES_UPDATED = "2026-12-23";
const LEGAL_UPDATED = "2026-12-23";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE_URL,
      lastModified: HOME_UPDATED,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/vrai-disponible-budget`,
      lastModified: GUIDES_UPDATED,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/lissage-factures-annuelles`,
      lastModified: GUIDES_UPDATED,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/simulateur-reste-a-vivre`,
      lastModified: GUIDES_UPDATED,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/budget-spf-finances-tax-on-web`,
      lastModified: GUIDES_UPDATED,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/confidentialite`,
      lastModified: LEGAL_UPDATED,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${SITE_URL}/cookies`,
      lastModified: LEGAL_UPDATED,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/mentions-legales`,
      lastModified: LEGAL_UPDATED,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];
}
