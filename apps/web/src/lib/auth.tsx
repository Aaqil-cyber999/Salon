import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  isAuthRetryableFetchError,
  type Session,
  type User,
} from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "./supabase";

type AuthContextValue = {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  /**
   * A stored session exists but its token could not be refreshed because the
   * network is down. The user stays signed in; callers show a reconnect screen
   * instead of the login page.
   */
  sessionUnavailable: boolean;
  retrySession: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
  ) => Promise<{ needsConfirmation: boolean }>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// Base-aware app URL so Supabase email links work under a Pages subpath.
function appBaseUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}

function friendlyAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "That email and password do not match. Try again or reset your password.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please confirm your email first. Check your inbox for the link.";
  }
  if (lower.includes("already registered")) {
    return "An account with that email already exists. Sign in instead.";
  }
  if (lower.includes("password should be")) {
    return "Choose a password with at least 8 characters.";
  }
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const queryClient = useQueryClient();
  const checkId = useRef(0);

  /**
   * Reads the persisted session. A retryable failure (offline at launch, the
   * Supabase host unreachable) means the refresh token is still on the device:
   * keep the user signed in and let the reconnect screen retry. Only a plain
   * `null` — no stored session or an invalid/revoked refresh token — signs out.
   */
  const checkSession = useCallback(async (): Promise<boolean> => {
    if (!supabase) return false;
    const id = ++checkId.current;

    /* auth-js retries an expired-token refresh with backoff for ~30s. Offline
     * that would leave the app spinning despite a usable refresh token, so
     * settle on the reconnect screen quickly. No stored session resolves
     * without a network call, so it wins the race instantly. */
    const pending = supabase.auth.getSession();
    let result: Awaited<typeof pending> | "offline";
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      result = await Promise.race([
        pending,
        new Promise<"offline">((resolve) =>
          window.setTimeout(() => resolve("offline"), 1200),
        ),
      ]);
    } else {
      result = await pending;
    }
    if (id !== checkId.current) return false;
    if (result === "offline") {
      setSessionUnavailable(true);
      return false;
    }
    const { data, error } = result;

    if (data.session) {
      setSession(data.session);
      setSessionUnavailable(false);
      return true;
    }
    if (error && isAuthRetryableFetchError(error)) {
      setSessionUnavailable(true);
      return false;
    }
    setSession(null);
    setSessionUnavailable(false);
    return false;
  }, []);

  const retrySession = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      await checkSession();
    } finally {
      setLoading(false);
    }
  }, [checkSession]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        if (!active) return;
        setSession(nextSession);
        if (nextSession) setSessionUnavailable(false);
        if (event === "SIGNED_OUT") {
          /* Explicit sign-out, or the refresh token was revoked/expired. */
          setSessionUnavailable(false);
        }
        setLoading(false);
      },
    );

    void checkSession().finally(() => {
      if (active) setLoading(false);
    });

    /* Recover without a reload when connectivity returns or the app is
     * brought back to the foreground (iOS/Android PWAs resume suspended). */
    const recheck = () => {
      if (navigator.onLine) void checkSession();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") recheck();
    };
    window.addEventListener("online", recheck);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      listener.subscription.unsubscribe();
      window.removeEventListener("online", recheck);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [checkSession]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error("Sign-in is not configured yet.");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(friendlyAuthError(error.message));
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, fullName: string) => {
      if (!supabase) throw new Error("Sign-up is not configured yet.");
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: appBaseUrl(),
        },
      });
      if (error) throw new Error(friendlyAuthError(error.message));
      return { needsConfirmation: !data.session };
    },
    [],
  );

  const resetPassword = useCallback(async (email: string) => {
    if (!supabase) throw new Error("Password reset is not configured yet.");
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${appBaseUrl()}reset-password`,
    });
    if (error) throw new Error(friendlyAuthError(error.message));
  }, []);

  const resendVerification = useCallback(async (email: string) => {
    if (!supabase) throw new Error("Email is not configured yet.");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: appBaseUrl() },
    });
    if (error) throw new Error(friendlyAuthError(error.message));
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (!supabase) throw new Error("Password reset is not configured yet.");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(friendlyAuthError(error.message));
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setSessionUnavailable(false);
    // Never let one account's warm dashboard cache leak to the next login.
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: supabaseConfigured,
      loading,
      session,
      user: session?.user ?? null,
      sessionUnavailable,
      retrySession,
      signIn,
      signUp,
      resetPassword,
      resendVerification,
      updatePassword,
      signOut,
    }),
    [
      session,
      loading,
      sessionUnavailable,
      retrySession,
      signIn,
      signUp,
      resetPassword,
      resendVerification,
      updatePassword,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
