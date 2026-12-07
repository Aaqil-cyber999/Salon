import { REFERENCE_ALPHABET, REFERENCE_LENGTH, REFERENCE_PREFIX } from "@barberbook/shared";

const encoder = new TextEncoder();

/** Cryptographically random base64url string (256 bits by default). */
export function randomToken(bytes = 32): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  let binary = "";
  for (const byte of buffer) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** SHA-256 of a secret, hex encoded. Only the hash is ever stored. */
export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

/** Constant-time string comparison for token hashes. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** Human-friendly booking reference, e.g. BK-7F3K9Q (no 0/O/1/I). */
export function generateReference(): string {
  const bytes = new Uint8Array(REFERENCE_LENGTH);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const byte of bytes) {
    code += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length];
  }
  return `${REFERENCE_PREFIX}${code}`;
}

export function normalizeReference(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}
