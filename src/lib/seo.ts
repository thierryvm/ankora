export const SITE_URL = "https://ankora.be";

export const SITE_NAME = "Ankora";

export const SITE_TITLE =
  "Ankora — Gestion budgétaire belge, lissage des factures & vrai disponible";

export const SITE_DESCRIPTION =
  "Ta banque montre ce qui s'est passé. Ankora révèle ce qui est déjà engagé : factures fixes, provisions annuelles lissées, plan SPF Finances, Tax-on-web et disponible réel par compte. Gratuit, privé et sans connexion bancaire forcée.";

export const SITE_KEYWORDS = [
  "Ankora",
  "gestion budgétaire Belgique",
  "application budget Belgique",
  "reste à vivre",
  "disponible réel",
  "lissage factures annuelles",
  "budget mensuel Belgique",
  "plan apurement SPF Finances",
  "suivi fiscal Tax-on-web",
  "alternative YNAB Belgique",
  "application budget gratuite sans banque",
  "épargne par projets",
  "enveloppes budgétaires",
  "PWA budget iPhone",
];

export const LANDING_FAQ_ITEMS = [
  {
    q: "Combien coûte Ankora ?",
    a: "Rien. Ankora est 100 % gratuit, sans publicité et sans revente de données. Toutes les fonctionnalités — multi-comptes, lissage des grosses factures, suivi SPF Finances & Tax-on-web, enveloppes souples et projets d'épargne — sont accessibles sans abonnement caché.",
  },
  {
    q: "Pourquoi utiliser Ankora alors que j'ai déjà l'app de ma banque ?",
    a: "L'app de ta banque affiche ce qui est déjà sorti, pas ce qui est déjà promis. Elle ne te prévient pas que l'assurance du 15, ta taxe de circulation annuelle ou ton plan SPF sont déjà engagés. Ankora calcule en direct ton vrai disponible du jour, compte par compte.",
  },
  {
    q: "Dois-je connecter mes identifiants bancaires ?",
    a: "Jamais. Ankora ne demande aucun mot de passe bancaire et ne fait aucun scraping bancaire. Tu gardes un contrôle total : encodage rapide en 3 secondes ou import de relevé quand tu le décides.",
  },
  {
    q: "Ankora donne-t-il des conseils financiers ou de placement ?",
    a: "Non. Ankora est un outil personnel d'organisation et de clarté budgétaire : séparation de tes comptes, lissage de tes factures annuelles et projection de tes mois à venir. Tu restes seul décisionnaire de ton argent.",
  },
  {
    q: "Où sont hébergées mes données et comment sont-elles protégées ?",
    a: "Tes données sont hébergées en Union européenne dans un espace strictement isolé par utilisateur. Tes numéros IBAN sont chiffrés en AES-256-GCM au repos, ta connexion est chiffrée de bout en bout, et tu peux exporter ou supprimer toutes tes données en un clic (RGPD).",
  },
] as const;
