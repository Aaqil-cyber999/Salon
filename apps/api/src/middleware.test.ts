import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import type { AppContext } from "./context";
import { ApiError } from "./errors";
import {
  requireOwner,
  requirePlatformAdmin,
  requireStaffScope,
  scopedStaffId,
} from "./middleware";

function buildApp(platformAdminRows: Array<{ userId: string }>) {
  const app = new Hono<AppContext>();

  // Stand-in for requireAuth + withDatabase: fixed user, fake lookup result.
  app.use("*", async (c, next) => {
    c.set("userId", "2b7f0a8e-9b3e-4a9a-9a3e-1f0a3b6c9d11");
    c.set(
      "db",
      {
        db: {
          select: () => ({
            from: () => ({
              where: () => ({
                limit: async () => platformAdminRows,
              }),
            }),
          }),
        },
      } as unknown as AppContext["Variables"]["db"],
    );
    await next();
  });

  app.get("/protected", requirePlatformAdmin, (c) => c.json({ ok: true }));

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json({ code: error.code }, error.status);
    }
    return c.json({ code: "internal_error" }, 500);
  });

  return app;
}

describe("requirePlatformAdmin", () => {
  it("rejects signed-in users without a platform_admins row", async () => {
    const res = await buildApp([]).request("/protected");
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ code: "forbidden" });
  });

  it("allows platform admins through", async () => {
    const res = await buildApp([
      { userId: "2b7f0a8e-9b3e-4a9a-9a3e-1f0a3b6c9d11" },
    ]).request("/protected");
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
  });
});

type Membership = AppContext["Variables"]["membership"];

function buildShopApp(membership: Membership) {
  const app = new Hono<AppContext>();

  app.use("*", async (c, next) => {
    c.set("membership", membership);
    await next();
  });

  app.get("/owner-only", requireOwner, (c) => c.json({ ok: true }));
  app.get("/staff-scope", requireStaffScope, (c) =>
    c.json({ staffId: scopedStaffId(c) ?? null }),
  );

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json({ code: error.code }, error.status);
    }
    return c.json({ code: "internal_error" }, 500);
  });

  return app;
}

const baseMembership: Membership = {
  shopId: "0b8a2a1e-6c1d-4f1e-9a8f-2d3c4b5a6e7f",
  role: "owner",
  memberId: "9d7c6b5a-4e3f-2a1b-8c9d-0e1f2a3b4c5d",
  staffId: null,
};

describe("requireOwner", () => {
  it("allows owners through", async () => {
    const res = await buildShopApp(baseMembership).request("/owner-only");
    expect(res.status).toBe(200);
  });

  it("rejects staff members", async () => {
    const res = await buildShopApp({
      ...baseMembership,
      role: "staff",
    }).request("/owner-only");
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ code: "forbidden" });
  });
});

describe("requireStaffScope", () => {
  it("rejects a staff account with no linked barber", async () => {
    const res = await buildShopApp({
      ...baseMembership,
      role: "staff",
      staffId: null,
    }).request("/staff-scope");
    expect(res.status).toBe(403);
  });

  it("scopes a linked staff account to its own barber id", async () => {
    const staffId = "9d7c6b5a-4e3f-2a1b-8c9d-0e1f2a3b4c5d";
    const res = await buildShopApp({
      ...baseMembership,
      role: "staff",
      staffId,
    }).request("/staff-scope");
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ staffId });
  });

  it("does not constrain owners", async () => {
    const res = await buildShopApp(baseMembership).request("/staff-scope");
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ staffId: null });
  });
});
