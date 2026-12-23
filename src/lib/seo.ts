import type { Metadata } from "next";

export const SITE_URL = "https://ankora.be";

export const SITE_NAME = "Ankora";

export const SITE_TITLE =
  "Ankora — Application budget gratuite, sans connexion bancaire";

/** What Ankora is, in one sentence: shown first on the landing page and given to search engines. */
export const SITE_DEFINITION = {
  what: "Ankora est une application de budget gratuite",
  benefit:
    ", faite en Belgique, qui te montre ce que tu peux vraiment dépenser une fois tes factures déduites.",
} as const;

export const SITE_DESCRIPTION = `${SITE_DEFINITION.what}${SITE_DEFINITION.benefit}`;

export const SITE_KEYWORDS = [
  "Ankora",
  "application budget francophone",
  "gestion budgétaire Belgique France Luxembourg",
  "vrai disponible",
  "reste à vivre",
  "lissage factures annuelles",
  "projection budget 12 mois",
  "règle 50 30 20",
  "import relevé bancaire CSV PDF sans banque",
  "application budget gratuite sans connexion bancaire",
  "alternative YNAB francophone",
  "plan apurement SPF Finances",
  "suivi fiscal Tax-on-web",
  "auditeur déclaration MyMinfin PDF",
  "PWA budget iPhone Android",
];

export const LANDING_FAQ_ITEMS = [
  {
    q: "Est-ce vraiment gratuit ?",
    a: "Oui, sans carte bancaire et sans publicité. Si une option avancée voit le jour, elle sera facultative et annoncée avant toute activation.",
  },
  {
    q: "J'ai déjà l'application de ma banque. Pourquoi Ankora ?",
    a: "Ta banque montre ce qui est déjà sorti. Ankora ajoute ce qui va sortir : les factures du mois et la part à garder pour les grosses factures de l'année.",
  },
  {
    q: "Est-ce que ça marche avec ma banque ?",
    a: "Oui, puisque rien n'est relié : tu notes tes soldes toi-même, en Belgique, en France ou au Luxembourg. Tous les montants sont en euros. L'import de relevés CSV ou PDF est une aide en plus : il est testé avec Belfius, et avec une autre banque il faut bien relire les lignes proposées.",
  },
  {
    q: "Je suis indépendant ou j'ai des impôts à étaler, c'est prévu ?",
    a: "Oui. En Belgique, tu peux activer un module en option pour suivre un plan de paiement au SPF Finances et préparer Tax-on-web. Il ne remplace pas un comptable.",
  },
] as const;

/** Metadata of a public sub-page, so that a shared link shows that page and not the home page. */
export function publicPageMetadata({
  title,
  description,
  path,
  type = "website",
}: {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
}): Metadata {
  const fullTitle = `${title} | ${SITE_NAME}`;
  const image = { url: "/opengraph-image", width: 1200, height: 630, alt: fullTitle };
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      locale: "fr_BE",
      url: path,
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      images: [image],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [image] },
  };
}
