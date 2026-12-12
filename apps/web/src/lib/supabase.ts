import type { SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/* Public by design: the URL and publishable key are sent to every browser. */
export const supabaseUrl = url;
export const supabaseAnonKey = anonKey;
export const supabaseConfigured = Boolean(url && anonKey);

/* Hosted builds read public data straight from Supabase instead of an API. */
export const staticSupabaseMode =
  (import.meta.env.VITE_PUBLIC_DATA_MODE as string | undefined) === "supabase";

let clientPromise: Promise<SupabaseClient | null> | null = null;

/**
 * Loads supabase-js on first use so the library stays out of the entry chunk
 * and downloads in parallel with the rest of the app. The promise is cached;
 * a failed load retries on the next call.
 */
export function getSupabase(): Promise<SupabaseClient | null> {
  if (!clientPromise) {
    const pending = (async () => {
      if (!url || !anonKey) return null;
      const { createClient } = await import("@supabase/supabase-js");
      return createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
    })();
    clientPromise = pending;
    pending.catch(() => {
      if (clientPromise === pending) clientPromise = null;
    });
  }
  return clientPromise;
}

/* Kick off the download at boot; auth waits on the same promise. */
if (supabaseConfigured) void getSupabase();
