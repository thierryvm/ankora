/**
 * Formatage en direct et validation bancaire ISO 13616 (Mod-97) des numéros IBAN
 * ainsi que garde-fous anti-saisie de numéro de carte (16 chiffres) ou CVV (3 chiffres).
 */

const IBAN_LENGTH_BY_COUNTRY: Record<string, number> = {
  BE: 16,
  FR: 27,
  LU: 20,
  NL: 18,
  DE: 22,
  LT: 20, // Revolut / néobanques
  IE: 22,
  GB: 22,
  CH: 21,
  ES: 24,
  IT: 27,
  PT: 25,
  AT: 20,
};

/** Nettoie et formate un IBAN par blocs de 4 caractères au fil de la saisie (ex. BE68 5390 0754 7034). */
export function formatIbanLive(raw: string): string {
  const clean = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 34);
  return clean.replace(/(.{4})(?=.)/g, "$1 ");
}

/** Vérification mathématique officielle ISO 7064 (MOD 97-10) sans BigInt nécessaire. */
function checkIbanMod97(cleanIban: string): boolean {
  const rearranged = cleanIban.slice(4) + cleanIban.slice(0, 4);
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i++) {
    const code = rearranged.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      remainder = (remainder * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      const val = code - 55; // A=10 .. Z=35
      remainder = (remainder * 100 + val) % 97;
    } else {
      return false;
    }
  }
  return remainder === 1;
}

export function validateIbanInput(raw: string): { valid: boolean; error: string | null } {
  const clean = raw.toUpperCase().replace(/[\s-]+/g, "");
  if (!clean) return { valid: true, error: null };

  // 1) Garde-fou sécurité : numéro de carte bancaire complet (13 à 19 chiffres sans code pays)
  if (/^\d{13,19}$/.test(clean)) {
    return {
      valid: false,
      error:
        "Ce numéro ressemble à un numéro de carte bancaire (16 chiffres). Par sécurité, saisissez uniquement un IBAN commençant par le code pays (ex. BE68 5390 0754 7034) ou laissez vide.",
    };
  }

  // 2) Format général IBAN : 2 lettres pays + 2 chiffres clé + 11 à 30 alphanumériques
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(clean)) {
    return {
      valid: false,
      error:
        "Format IBAN invalide. Un IBAN commence par 2 lettres de pays suivies de chiffres (ex. BE68 5390 0754 7034).",
    };
  }

  // 3) Longueur officielle pour les pays courants (BE, FR, LU, NL, DE, LT…)
  const country = clean.slice(0, 2);
  const expectedLen = IBAN_LENGTH_BY_COUNTRY[country];
  if (expectedLen && clean.length !== expectedLen) {
    return {
      valid: false,
      error: `Un IBAN ${country} doit contenir exactement ${expectedLen} caractères (${clean.length} saisis).`,
    };
  }

  // 4) Clé de contrôle officielle ISO 7064 Mod-97
  if (!checkIbanMod97(clean)) {
    return {
      valid: false,
      error: "Numéro IBAN incorrect (clé de contrôle invalide). Vérifiez les chiffres saisis.",
    };
  }

  return { valid: true, error: null };
}

export function validateCardLast4Input(raw: string): { valid: boolean; error: string | null } {
  const clean = raw.replace(/\s+/g, "");
  if (!clean) return { valid: true, error: null };

  if (!/^\d{4}$/.test(clean)) {
    return {
      valid: false,
      error:
        "Saisissez exactement les 4 derniers chiffres visibles sur la face avant de la carte (jamais le code CVV à 3 chiffres au dos).",
    };
  }

  return { valid: true, error: null };
}
