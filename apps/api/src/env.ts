/** Environment bindings shared by the Node dev server and Cloudflare Pages. */
export type Bindings = {
  DATABASE_URL?: string;
  HYPERDRIVE?: { connectionString: string };
  SUPABASE_URL?: string;
  SUPABASE_JWT_SECRET?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SELF_SIGNUP_ENABLED?: string;
  TURNSTILE_SECRET_KEY?: string;
  OTP_SECRET?: string;
  OTP_REQUIRED?: string;
  SMS_PROVIDER?: string;
  SMS_API_KEY?: string;
  SMS_USER_ID?: string;
  SMS_SENDER_ID?: string;
  APP_URL?: string;
  ENVIRONMENT?: string;
  NODE_ENV?: string;
};

export function resolveDatabaseUrl(env: Bindings): string {
  const url = env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "No database connection configured. Set DATABASE_URL (or bind Hyperdrive).",
    );
  }
  return url;
}

export function resolveSupabaseUrl(env: Bindings): string {
  if (!env.SUPABASE_URL) {
    throw new Error("SUPABASE_URL is not configured.");
  }
  return env.SUPABASE_URL.replace(/\/+$/, "");
}

export function isSelfSignupEnabled(env: Bindings): boolean {
  return (env.SELF_SIGNUP_ENABLED ?? "").toLowerCase() === "true";
}

export function isProduction(env: Bindings): boolean {
  return (
    (env.ENVIRONMENT ?? env.NODE_ENV ?? "").toLowerCase() === "production"
  );
}

export function appOrigins(env: Bindings): string[] {
  return (env.APP_URL ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}
