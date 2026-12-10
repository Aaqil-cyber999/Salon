import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { resolveAuthHome } from "../lib/auth-home";
import { useMe } from "../lib/shop";
import { AuthLoadingScreen } from "./auth-states";

/*
 * An installed PWA always cold-opens on the manifest start_url ("/"). With a
 * live session, send the person back to the area they work in: platform admins
 * to /admin, owners and barbers to the shop dashboard. Signed-out visitors
 * (customers book anonymously) stay on the home page as before.
 *
 * Only the first render of a document qualifies, so tapping the logo later in
 * the session still opens the home page.
 */
const basePath = import.meta.env.BASE_URL.replace(/\/+$/, "") || "/";

function launchedAtAppRoot(): boolean {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  return path === basePath;
}

export function LaunchRedirect() {
  const { loading, session } = useAuth();
  const me = useMe();
  const navigate = useNavigate();
  const [deciding, setDeciding] = useState(launchedAtAppRoot);

  useEffect(() => {
    if (!deciding) return;
    if (loading) return;
    if (!session || me.isError) {
      /* Signed out, or the role could not be loaded (offline): home is the
       * safe landing and the session is untouched. */
      setDeciding(false);
      return;
    }
    if (!me.data) return; // role lookup in flight
    setDeciding(false);
    navigate(resolveAuthHome(me.data), { replace: true });
  }, [deciding, loading, session, me.isError, me.data, navigate]);

  if (!deciding) return null;

  /* Cover the home page while the session and role resolve, so a cold open
   * never flashes the public page before the dashboard. */
  return (
    <div className="fixed inset-0 z-[60]">
      <AuthLoadingScreen />
    </div>
  );
}
