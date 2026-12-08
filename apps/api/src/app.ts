import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import type { AppContext } from "./context";
import { ApiError } from "./errors";
import { appOrigins } from "./env";
import { isExclusionViolation, isUniqueViolation } from "./lib/pg";
import {
  requestContext,
  withDatabase,
} from "./middleware";
import publicRoutes from "./routes/public";
import userRoutes from "./routes/user";
import shopRoutes from "./routes/shop";
import adminRoutes from "./routes/admin";

const app = new Hono<AppContext>().basePath("/api/v1");

app.use("*", secureHeaders());
app.use(
  "*",
  cors({
    origin: (origin, c) => {
      if (!origin) return "";
      const allowed = appOrigins(c.env);
      if (allowed.includes(origin)) return origin;
      if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return origin;
      }
      return allowed[0] ?? "";
    },
    allowHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    maxAge: 86400,
  }),
);
app.use("*", requestContext());
app.use("*", withDatabase());

app.get("/health", (c) =>
  c.json({ ok: true, time: new Date().toISOString() }),
);

app.route("/public", publicRoutes);
app.route("/", userRoutes);
app.route("/admin", adminRoutes);
app.route("/shops/:shopId", shopRoutes);

app.notFound((c) =>
  c.json(
    { error: { code: "not_found", message: "That route does not exist." } },
    404,
  ),
);

app.onError((error, c) => {
  if (error instanceof ApiError) {
    return c.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details === undefined ? {} : { details: error.details }),
        },
      },
      error.status,
    );
  }

  // The btree_gist exclusion constraint is the final guard against double
  // bookings, even when two requests race past the application checks.
  if (isExclusionViolation(error)) {
    return c.json(
      {
        error: {
          code: "slot_unavailable",
          message: "That time was just taken. Please pick another slot.",
        },
      },
      409,
    );
  }

  if (isUniqueViolation(error)) {
    return c.json(
      {
        error: {
          code: "conflict",
          message: "That change conflicts with something that already exists.",
        },
      },
      409,
    );
  }

  console.error(
    JSON.stringify({
      level: "error",
      requestId: c.get("requestId"),
      method: c.req.method,
      path: c.req.path,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    }),
  );

  return c.json(
    {
      error: {
        code: "internal_error",
        message: "Something went wrong on our side. Please try again.",
      },
    },
    500,
  );
});

export { app };
export default app;
