/* Pure helpers for the public-booking Edge Function, kept free of Deno APIs so
 * they can run under vitest as well as in the function runtime. */

export type BookingGuardBody = {
  slug: string;
  serviceId: string;
  staffId: string | null;
  startsAt: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customerNote: string | null;
  idempotencyKey: string | null;
  tokenHash: string;
  turnstileToken: string | undefined;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_HASH_RE = /^[0-9a-f]{64}$/i;

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > max) return undefined;
  return trimmed;
}

/** Returns null when the request body is not a usable booking request. */
export function parseBookingGuardBody(input: unknown): BookingGuardBody | null {
  if (!input || typeof input !== "object") return null;
  const body = input as Record<string, unknown>;

  const slug = text(body.slug, 120);
  const serviceId = typeof body.serviceId === "string" ? body.serviceId.trim() : "";
  const staffIdRaw = body.staffId;
  const startsAt = text(body.startsAt, 40);
  const customerName = text(body.customerName, 120);
  const customerPhone = text(body.customerPhone, 30);
  const customerEmail = optionalText(body.customerEmail, 254);
  const customerNote = optionalText(body.customerNote, 1000);
  const idempotencyKey = optionalText(body.idempotencyKey, 120);
  const tokenHash = typeof body.tokenHash === "string" ? body.tokenHash.trim() : "";
  const turnstileToken =
    typeof body.turnstileToken === "string" && body.turnstileToken
      ? body.turnstileToken
      : undefined;

  if (!slug || !UUID_RE.test(serviceId) || !startsAt || !customerName) return null;
  if (!customerPhone) return null;
  if (Number.isNaN(Date.parse(startsAt))) return null;
  if (!TOKEN_HASH_RE.test(tokenHash)) return null;
  if (customerEmail === undefined || customerNote === undefined) return null;
  if (idempotencyKey === undefined) return null;

  let staffId: string | null = null;
  if (staffIdRaw !== undefined && staffIdRaw !== null && staffIdRaw !== "") {
    if (typeof staffIdRaw !== "string" || !UUID_RE.test(staffIdRaw)) return null;
    staffId = staffIdRaw;
  }

  return {
    slug,
    serviceId,
    staffId,
    startsAt,
    customerName,
    customerPhone,
    customerEmail,
    customerNote,
    idempotencyKey,
    tokenHash,
    turnstileToken,
  };
}

/** Mirrors the client's ApiError status mapping for the RPC's error codes. */
export function statusForRpcCode(code: string | undefined): number {
  if (code === "not_found") return 404;
  if (
    code === "slot_unavailable" ||
    code === "conflict" ||
    code === "shop_suspended" ||
    code === "booking_limit_reached"
  ) {
    return 409;
  }
  return 400;
}
