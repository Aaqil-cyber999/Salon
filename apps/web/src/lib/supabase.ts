import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/* Public by design: the URL and publishable key are sent to every browser. */
export const supabaseUrl = url;
export const supabaseAnonKey = anonKey;

/**
 * Auth only. The browser never queries the database directly; every piece of
 * shop data goes through the API with the bearer token below.
 */
export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;

export const supabaseConfigured = Boolean(url && anonKey);

/* Hosted builds read public data straight from Supabase instead of an API. */
export const staticSupabaseMode =
  (import.meta.env.VITE_PUBLIC_DATA_MODE as string | undefined) === "supabase";
