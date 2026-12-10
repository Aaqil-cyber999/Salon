import type { MeResponse } from "@barberbook/shared";

/**
 * Where a signed-in account belongs after login or when it opens an auth page.
 *
 * Role model: platform admin, shop owner and barber (shop member with role
 * "staff"). Public customers never create an account — they book anonymously —
 * so an account without a membership is a new shop owner in the existing
 * onboarding flow.
 */
export type AuthHomePath = "/admin" | "/dashboard/today" | "/onboarding";

export function resolveAuthHome(me: MeResponse | null | undefined): AuthHomePath {
  if (me?.isPlatformAdmin) return "/admin";
  if (me && me.memberships.length > 0) return "/dashboard/today";
  return "/onboarding";
}

/** Only same-origin app paths, and never back into the sign-in screens. */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  if (/^\/(login|signup|admin\/login|forgot-password|reset-password)(\/|$|\?)/.test(value)) {
    return null;
  }
  return value;
}
