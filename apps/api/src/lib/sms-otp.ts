import type { Bindings } from "../env";
import { isProduction } from "../env";
import { ApiError } from "../errors";
import { constantTimeEqual, sha256Hex } from "./crypto";

export type OtpPurpose = "booking" | "lookup";

const CHALLENGE_TTL_MS = 5 * 60_000;
const VERIFIED_TTL_MS = 15 * 60_000;
const encoder = new TextEncoder();

// Ephemeral fallback secret for local dev when OTP_SECRET/SUPABASE_JWT_SECRET is unset.
const devFallbackSecret = crypto.randomUUID() + crypto.randomUUID();

function resolveOtpSecret(env: Bindings): string {
  const secret = env.OTP_SECRET?.trim() || env.SUPABASE_JWT_SECRET?.trim();
  if (secret) return secret;
  if (isProduction(env)) {
    throw new ApiError(
      500,
      "internal_error",
      "OTP signing secret is not configured.",
    );
  }
  return devFallbackSecret;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function signPayload(env: Bindings, payload: object): Promise<string> {
  const secret = resolveOtpSecret(env);
  const data = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifySignedPayload<T>(env: Bindings, token: string): Promise<T | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sigPart] = parts;
  if (!data || !sigPart) return null;

  const secret = resolveOtpSecret(env);
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expectedSig = toBase64Url(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(data))),
  );
  if (!constantTimeEqual(sigPart, expectedSig)) return null;

  try {
    return JSON.parse(new TextDecoder().decode(fromBase64Url(data))) as T;
  } catch {
    return null;
  }
}

export function generateOtpCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100_000 + (buf[0]! % 900_000));
}

export async function createOtpChallenge(
  env: Bindings,
  phoneE164: string,
  purpose: OtpPurpose,
): Promise<{ otpToken: string; code: string; expiresInSeconds: number }> {
  const code = generateOtpCode();
  const codeHash = await sha256Hex(`${phoneE164}:${purpose}:${code}`);
  const exp = Date.now() + CHALLENGE_TTL_MS;
  const otpToken = await signPayload(env, {
    kind: "challenge",
    phone: phoneE164,
    purpose,
    codeHash,
    exp,
  });
  return {
    otpToken,
    code,
    expiresInSeconds: Math.floor(CHALLENGE_TTL_MS / 1000),
  };
}

export async function verifyOtpChallenge(
  env: Bindings,
  otpToken: string,
  code: string,
  purpose: OtpPurpose,
): Promise<{ phone: string; phoneVerifiedToken: string }> {
  const payload = await verifySignedPayload<{
    kind?: string;
    phone?: string;
    purpose?: OtpPurpose;
    codeHash?: string;
    exp?: number;
  }>(env, otpToken);

  if (
    !payload ||
    payload.kind !== "challenge" ||
    !payload.phone ||
    payload.purpose !== purpose ||
    !payload.codeHash ||
    !payload.exp
  ) {
    throw new ApiError(400, "validation_error", "Invalid or expired OTP session.");
  }

  if (Date.now() > payload.exp) {
    throw new ApiError(400, "validation_error", "That OTP code has expired. Request a new one.");
  }

  const candidateHash = await sha256Hex(
    `${payload.phone}:${purpose}:${code.trim()}`,
  );
  if (!constantTimeEqual(candidateHash, payload.codeHash)) {
    throw new ApiError(400, "validation_error", "Incorrect verification code.");
  }

  const phoneVerifiedToken = await signPayload(env, {
    kind: "verified",
    phone: payload.phone,
    purpose,
    exp: Date.now() + VERIFIED_TTL_MS,
  });

  return { phone: payload.phone, phoneVerifiedToken };
}

export async function assertPhoneVerifiedToken(
  env: Bindings,
  token: string | undefined,
  phoneE164: string,
  purpose: OtpPurpose,
): Promise<void> {
  const required =
    (env.OTP_REQUIRED ?? "").toLowerCase() === "true" ||
    Boolean(env.SMS_API_KEY?.trim());
  if (!token) {
    if (!required) return;
    throw new ApiError(
      422,
      "validation_error",
      "Please verify your phone number with an OTP first.",
    );
  }

  const payload = await verifySignedPayload<{
    kind?: string;
    phone?: string;
    purpose?: OtpPurpose;
    exp?: number;
  }>(env, token);

  if (
    !payload ||
    payload.kind !== "verified" ||
    payload.phone !== phoneE164 ||
    payload.purpose !== purpose ||
    !payload.exp ||
    Date.now() > payload.exp
  ) {
    throw new ApiError(
      422,
      "validation_error",
      "Your phone verification expired. Please verify with a new OTP.",
    );
  }
}

/**
 * Dispatches an SMS OTP using the configured provider (`notify_lk`, `text_lk`,
 * or `twilio`). When no `SMS_API_KEY` is set in non-production environments,
 * logs the code and returns `devCode` so the flow can be tested locally.
 */
export async function sendSmsOtp(
  env: Bindings,
  phoneE164: string,
  code: string,
): Promise<{ devCode?: string }> {
  const apiKey = env.SMS_API_KEY?.trim();
  const provider = (env.SMS_PROVIDER ?? "").trim().toLowerCase();
  const senderId = env.SMS_SENDER_ID?.trim() || "bookbarber";
  const message = `Your bookbarber.lk verification code is ${code}. Valid for 5 minutes.`;

  if (!apiKey) {
    if (isProduction(env)) {
      throw new ApiError(
        502,
        "internal_error",
        "SMS verification is not configured yet. Please contact support.",
      );
    }
    console.log(`[OTP DEV] ${phoneE164} -> ${code}`);
    return { devCode: code };
  }

  if (provider === "notify_lk") {
    const userId = env.SMS_USER_ID?.trim();
    if (!userId) {
      throw new ApiError(500, "internal_error", "SMS_USER_ID is missing.");
    }
    const to = phoneE164.replace(/^\+/, "");
    const res = await fetch("https://app.notify.lk/api/v1/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: userId,
        api_key: apiKey,
        sender_id: senderId,
        to,
        message,
      }),
    });
    if (!res.ok) {
      throw new ApiError(502, "internal_error", "Could not send SMS verification code.");
    }
    return {};
  }

  if (provider === "text_lk") {
    const recipient = phoneE164.replace(/^\+/, "");
    const res = await fetch("https://app.text.lk/api/v3/sms/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        recipient,
        sender_id: senderId,
        type: "plain",
        message,
      }),
    });
    if (!res.ok) {
      throw new ApiError(502, "internal_error", "Could not send SMS verification code.");
    }
    return {};
  }

  if (provider === "twilio") {
    const accountSid = env.SMS_USER_ID?.trim();
    if (!accountSid) {
      throw new ApiError(500, "internal_error", "SMS_USER_ID (Twilio Account SID) is missing.");
    }
    const body = new URLSearchParams({
      To: phoneE164,
      From: senderId,
      Body: message,
    });
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${btoa(`${accountSid}:${apiKey}`)}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      },
    );
    if (!res.ok) {
      throw new ApiError(502, "internal_error", "Could not send SMS verification code.");
    }
    return {};
  }

  throw new ApiError(
    500,
    "internal_error",
    "Unsupported SMS_PROVIDER. Use notify_lk, text_lk, or twilio.",
  );
}
