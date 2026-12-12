import type { MeResponse } from "@barberbook/shared";
import { api, ApiError } from "./api";
import { getSupabase, staticSupabaseMode } from "./supabase";

function isRetryableAuthError(error: { name?: string } | null | undefined): boolean {
  return error?.name === "AuthRetryableFetchError";
}

type ShopStatus = "active" | "suspended" | "pending";

type MemberRow = {
  shop_id: string;
  role: "owner" | "staff";
  shops: {
    id: string;
    name: string;
    slug: string;
    status: ShopStatus;
  } | null;
  staff: Array<{ id: string }> | null;
};

/**
 * `/me` equivalent. Hosted static builds read the signed-in user's profile,
 * memberships and admin flag straight from Supabase (RLS-scoped to auth.uid()).
 */
export async function fetchMe(): Promise<MeResponse> {
  if (!staticSupabaseMode) {
    return api.get<MeResponse>("/me", { auth: true });
  }
  const supabase = await getSupabase();
  if (!supabase) throw new ApiError(500, "not_configured", "Sign-in is not configured.");

  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) {
    /* Offline or Supabase unreachable: the session is intact, so report a
     * transport error instead of pretending it was revoked. */
    const networkDown =
      isRetryableAuthError(authError) ||
      (typeof navigator !== "undefined" && !navigator.onLine);
    if (networkDown) {
      throw new ApiError(0, "network_error", "We could not reach the server.");
    }
    throw new ApiError(401, "unauthorized", "Please sign in again.");
  }
  const user = auth.user;

  const [profileRes, adminRes, memberRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id,email,full_name,phone")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("shop_members")
      .select("shop_id,role,shops(id,name,slug,status),staff(id)")
      .eq("user_id", user.id)
      .eq("is_active", true),
  ]);

  const firstError = profileRes.error ?? adminRes.error ?? memberRes.error;
  if (firstError) {
    const networkDown =
      (typeof navigator !== "undefined" && !navigator.onLine) ||
      /fetch|network|load failed/i.test(firstError.message);
    if (networkDown) {
      throw new ApiError(0, "network_error", "We could not reach the server.");
    }
    throw new ApiError(500, "static_query_failed", firstError.message);
  }

  let profile = profileRes.data as
    | { id: string; email: string; full_name: string | null; phone: string | null }
    | null;

  /* The API used to upsert profiles on /me; the static build must do it too. */
  if (!profile) {
    const fullName =
      typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : null;
    const created = await supabase
      .from("profiles")
      .insert({
        id: user.id,
        email: user.email ?? `${user.id}@unknown.local`,
        full_name: fullName,
      })
      .select("id,email,full_name,phone")
      .maybeSingle();
    profile = created.data as typeof profile;
  }

  const memberships = ((memberRes.data ?? []) as unknown as MemberRow[])
    .filter((row) => row.shops)
    .map((row) => ({
      shopId: row.shop_id,
      shopName: row.shops?.name ?? "",
      shopSlug: row.shops?.slug ?? "",
      shopStatus: row.shops?.status ?? "pending",
      role: row.role,
      staffId: row.staff?.[0]?.id ?? null,
    }))
    .sort((a, b) => a.shopName.localeCompare(b.shopName));

  return {
    profile: {
      id: user.id,
      email: profile?.email ?? user.email ?? "",
      fullName:
        profile?.full_name ??
        (typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name
          : null),
      phone: profile?.phone ?? null,
    },
    memberships,
    isPlatformAdmin: Boolean(adminRes.data),
  };
}
