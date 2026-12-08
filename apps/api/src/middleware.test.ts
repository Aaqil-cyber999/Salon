import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import type { AppContext } from "./context";
import { ApiError } from "./errors";
import { requirePlatformAdmin } from "./middleware";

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
