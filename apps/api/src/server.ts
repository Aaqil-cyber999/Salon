import { config } from "dotenv";
import { serve } from "@hono/node-server";
import app from "./app";
import type { Bindings } from "./env";

// Local development reads the repository's .env. In production the same
// bindings come from Cloudflare Pages (and Hyperdrive for the database).
config();

const bindings: Bindings = {
  DATABASE_URL: process.env.DATABASE_URL,
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_JWT_SECRET: process.env.SUPABASE_JWT_SECRET,
  VITE_SUPABASE_ANON_KEY: process.env.VITE_SUPABASE_ANON_KEY,
  SELF_SIGNUP_ENABLED: process.env.SELF_SIGNUP_ENABLED,
  TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
  APP_URL: process.env.APP_URL,
  ENVIRONMENT: process.env.ENVIRONMENT ?? process.env.NODE_ENV,
  NODE_ENV: process.env.NODE_ENV,
};

const port = Number(process.env.PORT ?? 8787);

serve(
  {
    fetch: (request) => app.fetch(request, bindings),
    port,
  },
  (info) => {
    console.log(`bookbarber.lk API listening on http://localhost:${info.port}`);
  },
);
