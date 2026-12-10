import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { Logo } from "../../components/brand";
import { Card } from "../../components/ui";
import { LockIcon } from "../../components/icons";
import {
  AuthLoadingScreen,
  SessionUnavailableScreen,
} from "../../components/auth-states";

export function RequireAuth({
  children,
  loginPath = "/login",
}: {
  children: ReactNode;
  /** Where to send signed-out visitors; admin routes use /admin/login. */
  loginPath?: string;
}) {
  const { configured, loading, session, sessionUnavailable, retrySession } =
    useAuth();
  const location = useLocation();

  if (!configured) return <AuthNotConfigured />;

  if (loading) return <AuthLoadingScreen />;

  /* A stored session that cannot be refreshed right now is not a sign-out. */
  if (!session && sessionUnavailable) {
    return <SessionUnavailableScreen onRetry={retrySession} />;
  }

  if (!session) {
    const next = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={`${loginPath}?next=${encodeURIComponent(next)}`}
        replace
      />
    );
  }

  return <>{children}</>;
}

export function AuthNotConfigured() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Logo />
      <Card className="mt-6 p-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <LockIcon size={20} />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-ink-950">
          Sign-in is not configured yet
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">
          The web app needs your Supabase project URL and publishable anon key.
          Add them to the root <code className="rounded bg-ink-100 px-1">.env</code>{" "}
          file and restart the dev server:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-ink-950 px-4 py-3 text-xs leading-relaxed text-paper/90">
          {`VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable anon key>`}
        </pre>
        <p className="mt-3 text-xs text-ink-400">
          The anon key is public by design. Row Level Security protects the data.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex text-sm font-semibold text-brand-700 underline underline-offset-4"
        >
          Back to the home page
        </Link>
      </Card>
    </div>
  );
}
