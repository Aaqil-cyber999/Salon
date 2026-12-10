import type { ReactNode } from "react";
import { useMe } from "../../lib/shop";
import {
  AuthLoadingScreen,
  SessionUnavailableScreen,
} from "../../components/auth-states";
import { AdminForbidden } from "./AdminForbidden";

/**
 * Frontend gate for /admin/*. The API independently enforces platform-admin
 * access on every /admin endpoint, so this only controls what renders.
 */
export function RequirePlatformAdmin({ children }: { children: ReactNode }) {
  const me = useMe();

  if (me.isLoading) return <AuthLoadingScreen />;

  /* Network failure is not "forbidden": keep the session and offer a retry. */
  if (me.isError && !me.data) {
    return (
      <SessionUnavailableScreen
        title="We can't check your admin access"
        description="You're still signed in. Reconnect and try again — nothing has been signed out."
        onRetry={() => {
          void me.refetch();
        }}
      />
    );
  }

  if (!me.data?.isPlatformAdmin) {
    return <AdminForbidden />;
  }

  return <>{children}</>;
}
