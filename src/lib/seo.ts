export const SITE_URL = "https://ankora.be";

export const SITE_NAME = "Ankora";

export const SITE_TITLE =
  "Ankora — Application francophone de budget, vrai disponible & lissage de factures (Belgique, France, Europe)";

export const SITE_DESCRIPTION =
  "Ankora est l'application francophone de gestion budgétaire (Belgique, France, Luxembourg, Suisse) qui calcule votre vrai disponible, lisse vos factures annuelles et projette vos 12 prochains mois, sans connexion bancaire. Modules fiscaux belges SPF Finances & Tax-on-web en option.";

export const SITE_KEYWORDS = [
  "Ankora",
  "application budget francophone",
  "gestion budgétaire Belgique France Luxembourg Suisse",
  "vrai disponible",
  "reste à vivre",
  "lissage factures annuelles",
  "projection budget 12 mois",
  "règle 50 30 20",
  "import relevé bancaire CSV sans banque",
  "application budget gratuite sans connexion bancaire",
  "alternative YNAB francophone",
  "plan apurement SPF Finances",
  "suivi fiscal Tax-on-web",
  "auditeur déclaration MyMinfin PDF",
  "PWA budget iPhone Android",
];

export const LANDING_FAQ_ITEMS = [
  {
    q: "Combien coûte Ankora ?",
    a: "Le cœur d'Ankora est 100 % gratuit, sans publicité et sans revente de données. Ankora est un projet indépendant à faible coût d'infrastructure, sans investisseurs ni régie publicitaire : le suivi multi-comptes, le vrai disponible, le lissage des factures annuelles, l'import CSV et la projection 12 mois sont librement accessibles, tout en laissant la porte ouverte à d'éventuelles options avancées plus tard.",
  },
  {
    q: "Dans quels pays francophones peut-on utiliser Ankora ?",
    a: "Ankora est une application 100 % francophone utilisable partout en Europe francophone (Belgique, France, Luxembourg, Suisse) et au-delà. Son cœur budgétaire universel fonctionne avec toutes les banques et néobanques (Revolut, N26, Wise, Belfius, BNP Paribas, ING, BoursoBank, Crédit Agricole…), et les modules fiscaux belges (SPF Finances, Tax-on-web, audit PDF MyMinfin) sont optionnels et activables en un clic.",
  },
  {
    q: "Pourquoi utiliser Ankora alors que j'ai déjà l'application de ma banque ?",
    a: "Une application bancaire affiche ce qui est déjà sorti, alors qu'Ankora révèle en direct ce qui est déjà engagé. En déduisant d'avance vos factures fixes à venir, vos provisions mensuelles lissées et votre épargne protégée, Ankora calcule votre vrai disponible du jour compte par compte.",
  },
  {
    q: "Dois-je connecter mes identifiants bancaires ?",
    a: "Non, Ankora ne demande jamais vos identifiants bancaires et n'utilise aucun agrégateur PSD2 tiers. Vous encodez vos dépenses en 3 secondes ou importez vos relevés bancaires CSV en quelques secondes ; la saisie d'un IBAN est 100 % facultative et sert uniquement à faciliter vos virements entre comptes.",
  },
  {
    q: "Où sont hébergées mes données et comment mon compte est-il protégé ?",
    a: "Vos données sont hébergées en Union européenne dans un espace strictement isolé par utilisateur et chiffré en AES-256-GCM au repos. Vous pouvez sécuriser l'accès par clé d'accès Passkey (Face ID, empreinte, Windows Hello) et double authentification (2FA), et exporter ou supprimer toutes vos données RGPD en un clic.",
  },
  {
    q: "Ankora donne-t-il des conseils financiers ou fiscaux ?",
    a: "Non, Ankora est exclusivement un outil personnel d'organisation et de clarté budgétaire. Il ne vend aucun crédit, ne donne aucun conseil de placement et ses modules fiscaux belges optionnels ne remplacent jamais un comptable ni la vérification officielle sur MyMinfin.",
  },
] as const;
