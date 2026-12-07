import { z } from "zod";

/**
 * Normalises a Sri Lankan mobile number to E.164 (+947XXXXXXXX).
 *
 * Accepted inputs: 07XXXXXXXX, 947XXXXXXXX, +947XXXXXXXX. Spaces, dashes,
 * dots and parentheses are ignored. Returns null for anything else.
 */
export function normalizeSriLankanPhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-().]/g, "");

  if (/^07\d{8}$/.test(cleaned)) {
    return `+94${cleaned.slice(1)}`;
  }
  if (/^947\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^\+947\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export const phoneSchema = z
  .string()
  .trim()
  .min(9, "Enter a phone number.")
  .max(20, "That phone number is too long.")
  .refine((value) => normalizeSriLankanPhone(value) !== null, {
    message: "Enter a valid Sri Lankan mobile number, for example 077 123 4567.",
  });

/** Display helper: +94771234567 -> 077 123 4567 */
export function formatSriLankanPhone(e164: string): string {
  const match = /^\+94(\d{9})$/.exec(e164);
  if (!match || !match[1]) return e164;
  const digits = match[1];
  return `0${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
}

/** Tel: link target. */
export function phoneHref(e164: string): string {
  return `tel:${e164}`;
}

/** WhatsApp click-to-chat link (free tier, no WhatsApp Business API). */
export function whatsappHref(
  e164: string,
  message?: string,
): string {
  const number = e164.replace(/^\+/, "");
  const base = `https://wa.me/${number}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
