import type { Bindings } from "../env";
import { ApiError } from "../errors";
import { isProduction } from "../env";

type TurnstileResponse = {
  success: boolean;
  "error-codes"?: string[];
};

/**
 * Verifies a Cloudflare Turnstile token on public write endpoints.
 * When no secret is configured the check is skipped in development and
 * fails closed in production.
 */
export async function verifyTurnstile(
  token: string | undefined,
  env: Bindings,
  remoteIp?: string,
): Promise<void> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    if (isProduction(env)) {
      throw new ApiError(
        500,
        "internal_error",
        "Bot protection is not configured.",
      );
    }
    return;
  }

  if (!token) {
    throw new ApiError(
      400,
      "turnstile_failed",
      "Please complete the security check and try again.",
    );
  }

  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  let result: TurnstileResponse;
  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body },
    );
    result = (await response.json()) as TurnstileResponse;
  } catch {
    throw new ApiError(
      502,
      "turnstile_failed",
      "We could not verify the security check. Please try again.",
    );
  }

  if (!result.success) {
    throw new ApiError(
      400,
      "turnstile_failed",
      "The security check failed. Please try again.",
    );
  }
}
