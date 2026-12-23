export interface SmartCategory {
  id: string;
  label: string;
  color: string;
  emoji: string;
  keywords: string[];
  defaultTaxCategory?: string;
}

export const SMART_CATEGORIES: SmartCategory[] = [
  {
    id: "Courses",
    label: "Courses & Alimentation",
    color: "#30d158",
    emoji: "🛒",
    keywords: [
      "colruyt", "delhaize", "carrefour", "lidl", "aldi", "intermarche", "match",
      "spar", "okay", "bio", "boulangerie", "boucherie", "courses", "supermarche", "magasin", "epicerie", "albert heijn",
    ],
  },
  {
    id: "Carburant & Mobilité",
    label: "Carburant & Mobilité",
    color: "#ff9f0a",
    emoji: "⛽",
    keywords: [
      "essence", "diesel", "carburant", "total", "q8", "lukoil", "dats", "esso", "shell",
      "texaco", "station", "plein", "parking", "peage", "sncb", "tec", "stib", "garage", "pneu", "lavage", "auto",
    ],
  },
  {
    id: "Restos & Sorties",
    label: "Restos & Sorties",
    color: "#ff375f",
    emoji: "🍽️",
    keywords: [
      "resto", "restaurant", "friterie", "pizza", "burger", "mcdo", "quick", "kfc",
      "deliveroo", "uber eats", "takeaway", "cafe", "bar", "cinema", "bistro", "brasserie", "snack", "sandwich",
    ],
  },
  {
    id: "Maison & Shopping",
    label: "Maison & Shopping",
    color: "#bf5af2",
    emoji: "🛍️",
    keywords: [
      "action", "ikea", "brico", "hubo", "gamma", "amazon", "bol", "coolblue", "mediamarkt",
      "fnac", "decathlon", "zara", "hm", "vetement", "chaussure", "meuble", "deco", "jardin",
    ],
  },
  {
    id: "Santé",
    label: "Santé & Pharmacie",
    color: "#64d2ff",
    emoji: "💊",
    keywords: [
      "pharmacie", "medecin", "docteur", "dentiste", "hopital", "kine", "mutuelle", "solidaris", "opticien", "lunettes",
    ],
  },
  {
    id: "Logement & Énergie",
    label: "Logement & Énergie",
    color: "#14b8a6",
    emoji: "🏠",
    keywords: [
      "loyer", "charges", "eau", "swde", "electricite", "gaz", "energyvision", "engie", "luminus", "chaudiere", "chauffage",
    ],
  },
  {
    id: "Abonnements IA",
    label: "Abonnements IA",
    color: "#a78bfa",
    emoji: "🤖",
    keywords: [
      "claude", "anthropic", "openai", "chatgpt", "cursor", "gemini", "openrouter",
      "moonshot", "mammouth", "perplexity", "midjourney", "copilot", "mistral", "groq", "ia",
    ],
  },
  {
    id: "Télécom & Abos",
    label: "Télécom & Abonnements",
    color: "#0a84ff",
    emoji: "📱",
    keywords: [
      "orange", "proximus", "voo", "telenet", "scarlet", "apple", "icloud", "spotify", "netflix", "prime", "dashlane", "internet", "gsm",
    ],
  },
  {
    id: "Impôts & Admin",
    label: "Impôts & Administration",
    color: "#ffd60a",
    emoji: "🏛️",
    keywords: [
      "spf", "impot", "taxe", "commune", "poubelle", "egout", "fgtb", "syndicat", "amende", "notaire",
    ],
    defaultTaxCategory: "impots_versements",
  },
  {
    id: "Famille & Dons",
    label: "Famille & Dons",
    color: "#ff6961",
    emoji: "❤️",
    keywords: [
      "pension", "enfant", "ecole", "creche", "don", "croix-rouge", "cadeau", "anniversaire",
    ],
  },
  {
    id: "Vie courante",
    label: "Vie courante",
    color: "#8e8e93",
    emoji: "💳",
    keywords: [],
  },
];

export interface FrequentMerchant {
  name: string;
  category: string;
  emoji: string;
  country?: "BE" | "FR" | "LU" | "DE";
}

export const FREQUENT_MERCHANTS: FrequentMerchant[] = [
  // Belgique — Courses & Supermarchés
  { name: "Colruyt", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Intermarché", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Delhaize", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "AD Delhaize", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Carrefour", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Carrefour Market", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Lidl", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Aldi", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Okay", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Spar", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Bio-Planet", category: "Courses", emoji: "🥬", country: "BE" },
  { name: "Match", category: "Courses", emoji: "🛒", country: "BE" },
  { name: "Boulangerie", category: "Courses", emoji: "🥖", country: "BE" },
  { name: "Boucherie", category: "Courses", emoji: "🥩", country: "BE" },

  // France — Courses & Maison
  { name: "E.Leclerc", category: "Courses", emoji: "🛒", country: "FR" },
  { name: "Auchan", category: "Courses", emoji: "🛒", country: "FR" },
  { name: "Grand Frais", category: "Courses", emoji: "🥬", country: "FR" },
  { name: "Super U", category: "Courses", emoji: "🛒", country: "FR" },
  { name: "Picard", category: "Courses", emoji: "❄️", country: "FR" },
  { name: "Leroy Merlin", category: "Maison & Shopping", emoji: "🔨", country: "FR" },
  { name: "Boulanger", category: "Maison & Shopping", emoji: "🔌", country: "FR" },

  // Luxembourg — Courses & Stations
  { name: "Cactus", category: "Courses", emoji: "🌵", country: "LU" },
  { name: "Pall Center", category: "Courses", emoji: "🛒", country: "LU" },
  { name: "Knauf Shopping", category: "Maison & Shopping", emoji: "🛍️", country: "LU" },
  { name: "Massen", category: "Courses", emoji: "🛒", country: "LU" },
  { name: "Aral", category: "Carburant & Mobilité", emoji: "⛽", country: "LU" },
  { name: "Esso", category: "Carburant & Mobilité", emoji: "⛽", country: "LU" },
  { name: "Shell", category: "Carburant & Mobilité", emoji: "⛽", country: "LU" },

  // Allemagne — Courses, Droguerie & Bricolage
  { name: "REWE", category: "Courses", emoji: "🛒", country: "DE" },
  { name: "EDEKA", category: "Courses", emoji: "🛒", country: "DE" },
  { name: "Kaufland", category: "Courses", emoji: "🛒", country: "DE" },
  { name: "dm-drogerie", category: "Santé", emoji: "🧴", country: "DE" },
  { name: "Rossmann", category: "Santé", emoji: "🧴", country: "DE" },
  { name: "Netto", category: "Courses", emoji: "🛒", country: "DE" },
  { name: "Penny", category: "Courses", emoji: "🛒", country: "DE" },
  { name: "Globus", category: "Courses", emoji: "🛒", country: "DE" },
  { name: "Hit", category: "Courses", emoji: "🛒", country: "DE" },
  { name: "OBI", category: "Maison & Shopping", emoji: "🔨", country: "DE" },
  { name: "Hornbach", category: "Maison & Shopping", emoji: "🔨", country: "DE" },
  { name: "Bauhaus", category: "Maison & Shopping", emoji: "🔨", country: "DE" },

  // Carburant & Mobilité (BE/EU)
  { name: "TotalEnergies", category: "Carburant & Mobilité", emoji: "⛽", country: "BE" },
  { name: "Dats 24", category: "Carburant & Mobilité", emoji: "⛽", country: "BE" },
  { name: "Q8", category: "Carburant & Mobilité", emoji: "⛽", country: "BE" },
  { name: "Lukoil", category: "Carburant & Mobilité", emoji: "⛽", country: "BE" },
  { name: "Gabriëls", category: "Carburant & Mobilité", emoji: "⛽", country: "BE" },
  { name: "Parking", category: "Carburant & Mobilité", emoji: "🅿️", country: "BE" },
  { name: "SNCB", category: "Carburant & Mobilité", emoji: "🚆", country: "BE" },
  { name: "TEC", category: "Carburant & Mobilité", emoji: "🚌", country: "BE" },

  // Santé, Maison, Shopping & Restos (BE)
  { name: "Pharmacie", category: "Santé", emoji: "💊", country: "BE" },
  { name: "Médecin", category: "Santé", emoji: "🩺", country: "BE" },
  { name: "Kruidvat", category: "Santé", emoji: "🧴", country: "BE" },
  { name: "Action", category: "Maison & Shopping", emoji: "🛍️", country: "BE" },
  { name: "Brico", category: "Maison & Shopping", emoji: "🔨", country: "BE" },
  { name: "Hubo", category: "Maison & Shopping", emoji: "🔨", country: "BE" },
  { name: "Gamma", category: "Maison & Shopping", emoji: "🔨", country: "BE" },
  { name: "Trafic", category: "Maison & Shopping", emoji: "🛍️", country: "BE" },
  { name: "Ikea", category: "Maison & Shopping", emoji: "🪑", country: "BE" },
  { name: "Mediamarkt", category: "Maison & Shopping", emoji: "💻", country: "BE" },
  { name: "Vanden Borre", category: "Maison & Shopping", emoji: "🔌", country: "BE" },
  { name: "Krëfel", category: "Maison & Shopping", emoji: "🔌", country: "BE" },
  { name: "Decathlon", category: "Maison & Shopping", emoji: "🏃", country: "BE" },
  { name: "Tom&Co", category: "Maison & Shopping", emoji: "🐾", country: "BE" },
  { name: "Aveve", category: "Maison & Shopping", emoji: "🌱", country: "BE" },
  { name: "Amazon", category: "Maison & Shopping", emoji: "📦" },
  { name: "Friterie", category: "Restos & Sorties", emoji: "🍟", country: "BE" },
  { name: "Quick", category: "Restos & Sorties", emoji: "🍔", country: "BE" },
  { name: "Restaurant", category: "Restos & Sorties", emoji: "🍽️", country: "BE" },
  { name: "Café / Bar", category: "Restos & Sorties", emoji: "☕", country: "BE" },

  // Abonnements & Outils IA (optionnels / flexibles)
  { name: "Anthropic Claude", category: "Abonnements IA", emoji: "🤖" },
  { name: "ChatGPT / OpenAI", category: "Abonnements IA", emoji: "🤖" },
  { name: "Cursor AI", category: "Abonnements IA", emoji: "🤖" },
  { name: "OpenRouter", category: "Abonnements IA", emoji: "🤖" },
  { name: "Google AI / Gemini", category: "Abonnements IA", emoji: "🤖" },
];

export function detectSmartCategory(text: string): SmartCategory | null {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  if (normalized.length < 2) return null;

  for (const cat of SMART_CATEGORIES) {
    for (const kw of cat.keywords) {
      if (normalized.includes(kw)) {
        return cat;
      }
    }
  }
  return null;
}

export function getCategoryMeta(name: string): SmartCategory {
  return (
    SMART_CATEGORIES.find((c) => c.id === name || c.label === name) ??
    SMART_CATEGORIES[SMART_CATEGORIES.length - 1]
  );
}

/** Names offered when correcting an imported statement, and the category they stand for. */
const CATEGORY_ALIASES: Record<string, string> = {
  "Shopping": "Maison & Shopping",
  "Logement & Factures": "Logement & Énergie",
  "Abonnements & Tech": "Télécom & Abos",
  "Famille & Enfants": "Famille & Dons",
};

/** One category can be saved under several names; a personal category keeps its own. */
export function resolveCategoryId(name: string): string {
  const clean = name.trim();
  return SMART_CATEGORIES.find((c) => c.label === clean)?.id ?? CATEGORY_ALIASES[clean] ?? clean;
}
