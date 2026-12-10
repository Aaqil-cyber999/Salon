import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../../lib/auth";
import { fetchMe } from "../../lib/me";
import { useI18n } from "../../lib/i18n";
import {
  Button,
  ErrorState,
  Field,
  Input,
  PasswordInput,
  useToast,
} from "../../components/ui";
import { AuthShell } from "./AuthShell";

const schema = z.object({
  email: z.string().trim().email("Enter your email address."),
  password: z.string().min(1, "Enter your password."),
});

type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const { t } = useI18n();
  const maybeT = (message?: string) => (message ? t(message) : undefined);
  const { configured, signIn } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const next = params.get("next") ?? "/dashboard";

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      await signIn(values.email, values.password);
      const me = await fetchMe();
      toast.push({ tone: "success", title: t("Welcome back.") });
      navigate(me.isPlatformAdmin ? "/admin" : next, { replace: true });
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : t("Could not sign in."),
      );
    }
  }

  return (
    <AuthShell
      title={t("Sign in")}
      subtitle={t(
        "Manage today's queue, your services and your booking link.",
      )}
      footer={
        <span className="block text-ink-500">
          {t("New to BookBarber?")}{" "}
          <Link
            to="/signup"
            className="font-semibold text-brand-700 underline underline-offset-4"
          >
            {t("Create an account")}
          </Link>
        </span>
      }
    >
      {!configured ? (
        <ErrorState message="Supabase auth is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the root .env file, then restart the dev server." />
      ) : (
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          {formError ? <ErrorState message={formError} /> : null}

          <Field
            label={t("Email")}
            error={maybeT(form.formState.errors.email?.message)}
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
            label={t("Password")}
            error={maybeT(form.formState.errors.password?.message)}
            hint={
              <Link
                to="/forgot-password"
                className="font-medium text-brand-700 underline underline-offset-2"
              >
                {t("Forgot?")}
              </Link>
            }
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
            {t("Sign in")}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
