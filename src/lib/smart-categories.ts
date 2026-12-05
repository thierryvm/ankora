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
