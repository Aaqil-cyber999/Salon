export const DEFAULT_TIMEZONE = "Asia/Colombo";
export const DEFAULT_CURRENCY = "LKR";

/** Slugs that must never resolve to a shop. */
export const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "app",
  "auth",
  "b",
  "book",
  "booking",
  "dashboard",
  "docs",
  "find-booking",
  "health",
  "login",
  "logout",
  "me",
  "new",
  "privacy",
  "reset-password",
  "s",
  "signup",
  "static",
  "support",
  "terms",
  "www",
]);

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

/** Statuses that hold a barber's time. Must match the SQL exclusion constraint. */
export const ACTIVE_BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "arrived",
  "in_progress",
] as const;

export const SLOT_INTERVAL_OPTIONS = [5, 10, 15, 20, 30, 45, 60] as const;

export const MAX_BOOKING_NOTE_LENGTH = 200;

export const REFERENCE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const REFERENCE_PREFIX = "BK-";
export const REFERENCE_LENGTH = 6;
