import type { ReactNode } from "react";
import { useMe } from "../../lib/shop";
import { Spinner } from "../../components/ui";
import { AdminForbidden } from "./AdminForbidden";

/**
 * Frontend gate for /admin/*. The API independently enforces platform-admin
 * access on every /admin endpoint, so this only controls what renders.
 */
export function RequirePlatformAdmin({ children }: { children: ReactNode }) {
  const me = useMe();

  if (me.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner className="h-7 w-7 text-brand-600" />
      </div>
    );
  }

  if (!me.data?.isPlatformAdmin) {
    return <AdminForbidden />;
  }

  return <>{children}</>;
}
