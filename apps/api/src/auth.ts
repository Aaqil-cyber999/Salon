import type { Bindings } from "./env";
import { unauthorized } from "./errors";
import { resolveSupabaseUrl } from "./env";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

type Verifier = (token: string) => Promise<JWTPayload>;

const jwksByProject = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getJwks(supabaseUrl: string) {
  const cached = jwksByProject.get(supabaseUrl);
  if (cached) return cached;
  const jwks = createRemoteJWKSet(
    new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`),
  );
  jwksByProject.set(supabaseUrl, jwks);
  return jwks;
}

function buildVerifier(env: Bindings): Verifier {
  const supabaseUrl = resolveSupabaseUrl(env);
  const issuer = `${supabaseUrl}/auth/v1`;
  const secret = env.SUPABASE_JWT_SECRET?.trim();

  if (secret) {
    const key = new TextEncoder().encode(secret);
    return async (token) => {
      const { payload } = await jwtVerify(token, key, {
        issuer,
        audience: "authenticated",
        algorithms: ["HS256"],
      });
      return payload;
    };
  }

  return async (token) => {
    const { payload } = await jwtVerify(token, getJwks(supabaseUrl), {
      issuer,
      audience: "authenticated",
      algorithms: ["ES256", "RS256", "EdDSA"],
    });
    return payload;
  };
}

export type AuthenticatedUser = {
  userId: string;
  email: string | null;
};

/**
 * Verifies a Supabase access token against the project's JWKS (or the legacy
 * HS256 secret). The API stores no sessions and no passwords.
 */
export async function verifyAccessToken(
  token: string,
  env: Bindings,
): Promise<AuthenticatedUser> {
  try {
    const payload = await buildVerifier(env)(token);
    if (!payload.sub) throw new Error("Token has no subject");
    return {
      userId: payload.sub,
      email: typeof payload.email === "string" ? payload.email : null,
    };
  } catch {
    throw unauthorized("Your session has expired. Please sign in again.");
  }
}
