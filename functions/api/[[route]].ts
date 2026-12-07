import app from "../../../apps/api/src/app";
import type { Bindings } from "../../../apps/api/src/env";

type PagesContext = {
  request: Request;
  env: Bindings;
};

/**
 * Cloudflare Pages Function. Every request under /api/* is handed to the
 * Hono app, which owns the /api/v1 base path and all routing.
 */
export const onRequest = (context: PagesContext) =>
  app.fetch(context.request, context.env);
