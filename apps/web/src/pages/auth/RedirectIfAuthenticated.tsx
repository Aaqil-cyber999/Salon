import type { ReactNode } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { resolveAuthHome, safeNextPath } from "../../lib/auth-home";
import { useMe } from "../../lib/shop";
import {
  AuthLoadingScreen,
  SessionUnavailableScreen,
} from "../../components/auth-states";

/**
 * Keeps auth screens off the screen for someone who already has a session:
 * resolves their role first, then sends them to the right home. Signed-out
 * visitors (and an unreachable backend with no session) see the children.
 */
export function RedirectIfAuthenticated({
  children,
  adminOnly = false,
}: {
  children: ReactNode;
  /** Admin sign-in keeps its form for a signed-in non-admin who wants to switch. */
  adminOnly?: boolean;
}) {
  const { loading, session, sessionUnavailable, retrySession } = useAuth();
  const [params] = useSearchParams();
  const me = useMe();

  if (loading) return <AuthLoadingScreen />;

  if (!session) {
    if (sessionUnavailable) {
      return <SessionUnavailableScreen onRetry={retrySession} />;
    }
    return <>{children}</>;
  }

  if (me.isLoading) return <AuthLoadingScreen />;

  if (adminOnly) {
    if (me.data?.isPlatformAdmin) return <Navigate to="/admin" replace />;
    return <>{children}</>;
  }

  const next = safeNextPath(params.get("next"));
  return <Navigate to={next ?? resolveAuthHome(me.data)} replace />;
}
