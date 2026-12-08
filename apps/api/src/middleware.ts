import { and, eq } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import {
  platformAdmins,
  shopMembers,
  shopSettings,
  shops,
  staff,
} from "@barberbook/db";
import type { AppContext } from "./context";
import type { Bindings } from "./env";
import { verifyAccessToken } from "./auth";
import { getDatabase } from "./db";
import { ApiError, forbidden, notFound, unauthorized } from "./errors";
import { consumeRateLimit } from "./lib/rate-limit";

export function clientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headers.get("x-real-ip") ??
    "local"
  );
}

export function requestContext(): MiddlewareHandler<AppContext> {
  return async (c, next) => {
    c.set("requestId", crypto.randomUUID());
    c.header("X-Request-Id", c.get("requestId"));
    await next();
  };
}

export function withDatabase(): MiddlewareHandler<AppContext> {
  return async (c, next) => {
    c.set("db", getDatabase(c.env));
    await next();
  };
}

export function rateLimit(options: {
  name: string;
  limit: number;
  windowMs: number;
}): MiddlewareHandler<AppContext> {
  return async (c, next) => {
    const key = `${options.name}:${clientIp(c.req.raw.headers)}`;
    const result = consumeRateLimit(key, options.limit, options.windowMs);
    if (!result.ok) {
      c.header("Retry-After", String(result.retryAfterSeconds));
      throw new ApiError(
        429,
        "rate_limited",
        "Too many requests. Please wait a moment and try again.",
      );
    }
    await next();
  };
}

/**
 * Verifies the bearer token and stores the user id on the request context.
 * Runs before every private route.
 */
export const requireAuth: MiddlewareHandler<AppContext> = async (c, next) => {
  const header = c.req.header("Authorization");
  if (!header?.startsWith("Bearer ")) {
    throw unauthorized();
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) throw unauthorized();
  const user = await verifyAccessToken(token, c.env as Bindings);
  c.set("userId", user.userId);
  c.set("userEmail", user.email);
  await next();
};

/**
 * Proves the signed-in user has an active membership for the shop in the
 * URL. Any failure is a 404 so shop existence is not leaked.
 */
export const loadShopMembership: MiddlewareHandler<AppContext> = async (
  c,
  next,
) => {
  const shopId = c.req.param("shopId");
  if (!shopId) throw notFound();

  const db = c.get("db").db;
  const [row] = await db
    .select({
      shop: shops,
      settings: shopSettings,
      memberId: shopMembers.id,
      role: shopMembers.role,
      staffId: staff.id,
      staff: staff,
    })
    .from(shops)
    .innerJoin(
      shopMembers,
      and(
        eq(shopMembers.shopId, shops.id),
        eq(shopMembers.userId, c.get("userId")),
        eq(shopMembers.isActive, true),
      ),
    )
    .leftJoin(
      staff,
      and(eq(staff.shopId, shops.id), eq(staff.memberId, shopMembers.id)),
    )
    .leftJoin(shopSettings, eq(shopSettings.shopId, shops.id))
    .where(eq(shops.id, shopId))
    .limit(1);

  if (!row || !row.settings) throw notFound("Shop not found.");
  if (row.shop.status === "pending") {
    throw forbidden("This shop is waiting for platform approval.");
  }

  c.set("shop", row.shop);
  c.set("settings", row.settings);
  c.set("staffRow", row.staff ?? null);
  c.set("membership", {
    shopId: row.shop.id,
    role: row.role,
    memberId: row.memberId,
    staffId: row.staffId ?? null,
  });
  await next();
};

export const requireOwner: MiddlewareHandler<AppContext> = async (c, next) => {
  if (c.get("membership").role !== "owner") {
    throw forbidden("Only the shop owner can do this.");
  }
  await next();
};

/** Platform staff are looked up per request from `platform_admins`. */
export const requirePlatformAdmin: MiddlewareHandler<AppContext> = async (
  c,
  next,
) => {
  const [row] = await c
    .get("db")
    .db.select({ userId: platformAdmins.userId })
    .from(platformAdmins)
    .where(eq(platformAdmins.userId, c.get("userId")))
    .limit(1);
  if (!row) throw forbidden("Platform admin access is required.");
  await next();
};

/** A staff account with no linked barber record can only read the shop. */
export const requireStaffScope: MiddlewareHandler<AppContext> = async (
  c,
  next,
) => {
  if (
    c.get("membership").role === "staff" &&
    !c.get("membership").staffId
  ) {
    throw forbidden("Your account is not linked to a barber yet.");
  }
  await next();
};

export function scopedStaffId(c: {
  get: (key: "membership") => AppContext["Variables"]["membership"];
}): string | null | undefined {
  const membership = c.get("membership");
  return membership.role === "staff" ? membership.staffId : undefined;
}
