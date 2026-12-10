/* ---------------------------------------------------------------------------
 * public-booking — Supabase Edge Function (Deno).
 *
 * The static GitHub Pages build has no API server, so online bookings come
 * here instead of calling create_public_booking directly:
 *
 *   browser -> Turnstile token -> this function -> rate limit -> RPC
 *
 * The function verifies the Cloudflare token, records the attempt for the
 * hashed client IP, and only then calls create_public_booking with the service
 * role. Direct anon EXECUTE on that RPC is revoked in migration 0006.
 *
 * Secrets: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected by
 * Supabase; TURNSTILE_SECRET_KEY, BOOKING_RATE_LIMIT (default 20) and
 * BOOKING_RATE_WINDOW_SECONDS (default 600) are project secrets.
 * ------------------------------------------------------------------------- */

import {
  parseBookingGuardBody,
  statusForRpcCode,
} from "../_shared/booking-guard.ts";

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TURNSTILE_SECRET = Deno.env.get("TURNSTILE_SECRET_KEY") ?? "";
const IP_SALT = Deno.env.get("BOOKING_IP_SALT") ?? "";
const RATE_LIMIT = Number(Deno.env.get("BOOKING_RATE_LIMIT") ?? "20");
const RATE_WINDOW_SECONDS = Number(
  Deno.env.get("BOOKING_RATE_WINDOW_SECONDS") ?? "600",
);

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers":
    "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-max-age": "86400",
};

type Failure = {
  status: number;
  code: string;
  message: string;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...CORS_HEADERS },
  });
}

function fail(status: number, code: string, message: string): Response {
  return json({ error: { code, message } }, status);
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyTurnstile(
  token: string | undefined,
  remoteIp: string,
): Promise<Failure | null> {
  if (!TURNSTILE_SECRET) {
    return {
      status: 500,
      code: "internal_error",
      message: "Bot protection is not configured.",
    };
  }
  if (!token) {
    return {
      status: 400,
      code: "turnstile_failed",
      message: "Please complete the security check and try again.",
    };
  }

  const body = new URLSearchParams({
    secret: TURNSTILE_SECRET,
    response: token,
  });
  if (remoteIp && remoteIp !== "unknown") body.set("remoteip", remoteIp);

  let success = false;
  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body,
        signal: AbortSignal.timeout(5000),
      },
    );
    const result = (await response.json()) as { success?: boolean };
    success = result.success === true;
  } catch {
    return {
      status: 502,
      code: "turnstile_failed",
      message: "We could not verify the security check. Please try again.",
    };
  }

  if (!success) {
    return {
      status: 400,
      code: "turnstile_failed",
      message: "The security check failed. Please try again.",
    };
  }
  return null;
}

async function callRpc(name: string, args: Record<string, unknown>) {
  return fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(args),
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return fail(405, "method_not_allowed", "Use POST.");
  }
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return fail(500, "internal_error", "Server is not configured.");
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return fail(400, "validation_error", "We could not read the booking details.");
  }

  const body = parseBookingGuardBody(payload);
  if (!body) {
    return fail(400, "validation_error", "We could not read the booking details.");
  }

  const forwarded = req.headers.get("x-forwarded-for") ?? "";
  const remoteIp = forwarded.split(",")[0]?.trim() || "unknown";
  const ipHash = await sha256Hex(`${remoteIp}|${IP_SALT}`);

  let allowed = false;
  try {
    const response = await callRpc("claim_booking_attempt", {
      p_ip_hash: ipHash,
      p_slug: body.slug,
      p_limit: Number.isFinite(RATE_LIMIT) ? RATE_LIMIT : 20,
      p_window_seconds: Number.isFinite(RATE_WINDOW_SECONDS)
        ? RATE_WINDOW_SECONDS
        : 600,
    });
    if (!response.ok) {
      console.error("claim_booking_attempt failed", response.status);
      return fail(502, "internal_error", "Please try again in a moment.");
    }
    allowed = (await response.json()) === true;
  } catch {
    console.error("claim_booking_attempt request failed");
    return fail(502, "internal_error", "Please try again in a moment.");
  }

  if (!allowed) {
    return fail(
      429,
      "rate_limited",
      "Too many attempts. Please wait a minute and try again.",
    );
  }

  const turnstileFailure = await verifyTurnstile(body.turnstileToken, remoteIp);
  if (turnstileFailure) {
    return fail(
      turnstileFailure.status,
      turnstileFailure.code,
      turnstileFailure.message,
    );
  }

  let response: Response;
  try {
    response = await callRpc("create_public_booking", {
      p_slug: body.slug,
      p_service_id: body.serviceId,
      p_staff_id: body.staffId,
      p_starts_at: body.startsAt,
      p_customer_name: body.customerName,
      p_customer_phone: body.customerPhone,
      p_customer_email: body.customerEmail,
      p_note: body.customerNote,
      p_idempotency_key: body.idempotencyKey,
      p_token_hash: body.tokenHash,
    });
  } catch {
    console.error("create_public_booking request failed");
    return fail(502, "internal_error", "Please try again in a moment.");
  }

  if (!response.ok) {
    console.error("create_public_booking failed", response.status);
    return fail(502, "internal_error", "Please try again in a moment.");
  }

  const data = (await response.json()) as {
    error?: { code?: string; message?: string };
  };
  if (data?.error?.code) {
    return json(data, statusForRpcCode(data.error.code));
  }
  return json(data, 200);
});
