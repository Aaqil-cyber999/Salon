import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../../lib/auth";
import { ApiError } from "../../lib/api";
import { fetchMe } from "../../lib/me";
import { RedirectIfAuthenticated } from "./RedirectIfAuthenticated";
import { Logo } from "../../components/brand";
import {
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  PasswordInput,
} from "../../components/ui";
import { ShieldIcon } from "../../components/icons";

const schema = z.object({
  email: z.string().trim().email("Enter your email address."),
  password: z.string().min(1, "Enter your password."),
});

type FormValues = z.infer<typeof schema>;

/** Superadmin-only sign in. Shop owners use /login instead. */
export default function AdminLoginPage() {
  const { configured, signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const next = params.get("next") ?? "/admin";

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      await signIn(values.email, values.password);
      const me = await fetchMe();
      if (!me.isPlatformAdmin) {
        await signOut();
        setFormError(
          "This account is not a platform administrator. Shop owners should sign in at /login.",
        );
        return;
      }
      navigate(next.startsWith("/admin") ? next : "/admin", { replace: true });
    } catch (error) {
      setFormError(
        error instanceof ApiError || error instanceof Error
          ? error.message
          : "Could not sign in.",
      );
    }
  }

  return (
    <RedirectIfAuthenticated adminOnly>
    <div className="theme-light min-h-screen bg-ink-950">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Logo />
        <Link
          to="/"
          className="text-sm font-medium text-paper/60 hover:text-paper"
        >
          Back to home
        </Link>
      </header>

      <main className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
        <Card className="p-6 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-500/15 text-gold-600">
            <ShieldIcon size={20} />
          </div>
          <h1 className="mt-4 text-2xl font-semibold text-ink-950">
            Platform admin
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-ink-500">
            Sign in to manage every shop on bookbarber.lk. Shop owners sign in at{" "}
            <Link
              to="/login"
              className="font-semibold text-brand-700 underline underline-offset-2"
            >
              /login
            </Link>
            .
          </p>

          {!configured ? (
            <div className="mt-6">
              <ErrorState message="Supabase auth is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the root .env file, then restart the dev server." />
            </div>
          ) : (
            <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
              {formError ? <ErrorState message={formError} /> : null}

              <Field
                label="Admin email"
                error={form.formState.errors.email?.message}
                required
              >
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  {...form.register("email")}
                />
              </Field>

              <Field
                label="Password"
                error={form.formState.errors.password?.message}
                required
              >
                <PasswordInput
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...form.register("password")}
                />
              </Field>

              <Button
                type="submit"
                variant="accent"
                className="w-full"
                loading={form.formState.isSubmitting}
                disabled={!configured}
              >
                Sign in as admin
              </Button>
            </form>
          )}
        </Card>
      </main>
    </div>
    </RedirectIfAuthenticated>
  );
}
