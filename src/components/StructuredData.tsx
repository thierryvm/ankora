import {
  LANDING_FAQ_ITEMS,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";

export function StructuredData() {
  const softwareAppSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    alternateName: "Ankora Budget",
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web, iOS, Android",
    inLanguage: "fr",
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    areaServed: [
      { "@type": "Country", name: "Belgium" },
      { "@type": "Country", name: "France" },
      { "@type": "Country", name: "Luxembourg" },
      { "@type": "Country", name: "Switzerland" },
    ],
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "EUR",
      description: "Cœur d'Ankora 100 % gratuit, sans publicité et sans revente de données.",
    },
    featureList: [
      "Vrai disponible du jour calculé compte par compte après déduction des factures engagées",
      "Lissage automatique des grosses factures annuelles (assurance, eau, impôts, taxe voiture) avec alerte à 30 jours",
      "Import de relevés bancaires CSV et PDF en quelques secondes et saisie rapide sans identifiants bancaires",
      "Projection budgétaire mois par mois sur 12 mois et diagnostic de santé 50/30/20",
      "Modules fiscaux belges optionnels en 1 clic : plans SPF Finances, Tax-on-web et auditeur PDF MyMinfin",
      "Application installable PWA avec rappels dans l'application, mode hors-ligne, Passkey, 2FA et chiffrement AES-256-GCM en UE",
    ],
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    alternateName: "Ankora — Budget francophone",
    url: SITE_URL,
    inLanguage: "fr",
    description: SITE_DESCRIPTION,
  };

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    alternateName: "Ankora Budget",
    url: SITE_URL,
    logo: `${SITE_URL}/apple-icon`,
    sameAs: ["https://github.com/thierryvm/ankora"],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: LANDING_FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareAppSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
    </>
  );
}
