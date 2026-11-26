export const PIN_REGEX = /^\d{4}$/;
export const PHONE_AUTH_EMAIL_DOMAIN = 'phone.dokya.app';

export function isValidSecretPin(pin: string): boolean {
  return PIN_REGEX.test(pin.trim());
}

export function formatPhoneToE164(prefix: string, rawInput: string): string {
  const cleaned = rawInput.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }
  const digits = cleaned.replace(/\D/g, '').replace(/^0+/, '');
  return `${prefix}${digits}`;
}

export function isValidE164Phone(e164Phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(e164Phone.trim());
}

export function phoneToSyntheticEmail(e164Phone: string): string {
  const digits = e164Phone.replace(/\D/g, '');
  if (digits.length < 8) {
    throw new Error('Numéro de téléphone invalide.');
  }
  return `tel.${digits}@${PHONE_AUTH_EMAIL_DOMAIN}`;
}

export function isPhoneAuthEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase().endsWith(`@${PHONE_AUTH_EMAIL_DOMAIN}`));
}

export function extractPhoneFromSyntheticEmail(email?: string | null): string {
  if (!email) return '';
  const match = email.trim().toLowerCase().match(/^tel\.(\d{8,15})@phone\.dokya\.app$/);
  return match ? `+${match[1]}` : '';
}

export function derivePhoneAuthPassword(e164Phone: string, pin: string): string {
  const digits = e164Phone.replace(/\D/g, '');
  const cleanPin = pin.trim();
  if (digits.length < 8) {
    throw new Error('Numéro de téléphone invalide.');
  }
  if (!PIN_REGEX.test(cleanPin)) {
    throw new Error('Le code secret doit contenir exactement 4 chiffres numériques.');
  }
  return `Dokya#PIN#${digits}#${cleanPin}!`;
}

/**
 * Computes a deterministic salted SHA-256 hash of a user's 4-digit security PIN.
 * Format: "sha256$<64 lowercase hex chars>" (71 characters total).
 * Using the user's UID as salt prevents rainbow table lookups across accounts while
 * allowing Firestore security rules to compare submitted hashes server-side.
 */
export async function hashSecretPin(uid: string, pin: string): Promise<string> {
  const cleanUid = uid.trim();
  const cleanPin = pin.trim();
  if (!cleanUid) {
    throw new Error('Identifiant utilisateur requis pour sécuriser le code secret.');
  }
  if (!PIN_REGEX.test(cleanPin)) {
    throw new Error('Le code secret doit contenir exactement 4 chiffres numériques.');
  }

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Le chiffrement sécurisé Web Crypto est indisponible dans ce navigateur.');
  }

  const encoded = new TextEncoder().encode(`dokya-pin-v1:${cleanUid}:${cleanPin}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256$${hex}`;
}
