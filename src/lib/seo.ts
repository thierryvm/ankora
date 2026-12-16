export const SITE_URL = "https://ankora.be";

export const SITE_NAME = "Ankora";

export const SITE_TITLE =
  "Ankora — Application francophone de budget, vrai disponible & lissage de factures (Belgique, France, Europe)";

export const SITE_DESCRIPTION =
  "Ankora est l'application francophone de gestion budgétaire (Belgique, France, Luxembourg, Suisse) qui calcule ton vrai disponible, lisse tes factures annuelles et projette tes 12 prochains mois, sans connexion bancaire. Modules fiscaux belges SPF Finances & Tax-on-web en option.";

export const SITE_KEYWORDS = [
  "Ankora",
  "application budget francophone",
  "gestion budgétaire Belgique France Luxembourg Suisse",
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
    q: "Combien coûte Ankora ?",
    a: "Pendant toute la phase de lancement, Ankora est 100 % gratuit, sans carte bancaire, sans publicité et sans revente de données. Le cœur budgétaire manuel (multi-comptes, vrai disponible, lissage annuel, import CSV/PDF, projection 12 mois) a vocation à rester gratuit. D'éventuelles options avancées facultatives pourront être proposées plus tard, toujours de manière transparente avant toute activation.",
  },
  {
    q: "Dans quels pays francophones puis-je utiliser Ankora ?",
    a: "Ankora est une application 100 % francophone utilisable partout en Europe francophone (Belgique, France, Luxembourg, Suisse) et au-delà. Son cœur budgétaire universel fonctionne avec toutes les banques et néobanques (Revolut, N26, Wise, Belfius, BNP Paribas, ING, BoursoBank, Crédit Agricole…), et les modules fiscaux belges (SPF Finances, Tax-on-web, audit PDF MyMinfin) sont optionnels et activables en un clic.",
  },
  {
    q: "Pourquoi utiliser Ankora alors que j'ai déjà l'application de ma banque ?",
    a: "Une application bancaire affiche ce qui est déjà sorti, alors qu'Ankora révèle en direct ce qui est déjà engagé. En déduisant d'avance tes factures fixes à venir, tes provisions mensuelles lissées et ton épargne protégée, Ankora calcule ton vrai disponible du jour compte par compte.",
  },
  {
    q: "Dois-je connecter mes identifiants bancaires ?",
    a: "Non, Ankora ne demande jamais tes identifiants bancaires et n'utilise aucun agrégateur PSD2 tiers. Tu saisis tes dépenses en quelques secondes ou importes tes relevés bancaires CSV ou PDF (analysés en mémoire vive, jamais stockés) ; la saisie d'un IBAN est 100 % facultative et sert uniquement à faciliter tes virements entre comptes.",
  },
  {
    q: "Où sont hébergées mes données et comment mon compte est-il protégé ?",
    a: "Tes données sont hébergées en Union européenne (base PostgreSQL isolée par utilisateur) avec chiffrement AES-256-GCM des données sensibles au repos. Tu peux sécuriser l'accès par clé d'accès Passkey (Face ID, empreinte, Windows Hello) et double authentification (2FA), et exporter ou supprimer toutes tes données RGPD en un clic.",
  },
  {
    q: "Ankora donne-t-il des conseils financiers ou fiscaux ?",
    a: "Non, Ankora est exclusivement un outil personnel d'organisation et de clarté budgétaire. Il ne vend aucun crédit, ne donne aucun conseil de placement et ses modules fiscaux belges optionnels ne remplacent jamais un comptable ni la vérification officielle sur MyMinfin.",
  },
] as const;
