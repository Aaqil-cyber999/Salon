import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../../lib/auth";
import { resolveAuthHome, safeNextPath } from "../../lib/auth-home";
import { fetchMe } from "../../lib/me";
import { useI18n } from "../../lib/i18n";
import { RedirectIfAuthenticated } from "./RedirectIfAuthenticated";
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
  const { configured, signIn, resendVerification } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">(
    "idle",
  );
  const next = params.get("next");

  const needsConfirmation = Boolean(
    formError && /confirm your email/i.test(formError),
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    setResendState("idle");
    try {
      await signIn(values.email, values.password);
      toast.push({ tone: "success", title: t("Welcome back.") });
      let target = safeNextPath(next);
      if (!target) {
        try {
          target = resolveAuthHome(await fetchMe());
        } catch {
          /* Role lookup failed right after sign-in; the dashboard shell
           * resolves the shop (or admin can open /admin) from here. */
          target = "/dashboard";
        }
      }
      navigate(target, { replace: true });
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : t("Could not sign in."),
      );
    }
  }

  async function onResendVerification() {
    const email = form.getValues("email").trim();
    if (!email || resendState === "sending") return;
    setResendState("sending");
    try {
      await resendVerification(email);
      setResendState("sent");
      toast.push({
        tone: "success",
        title: t("Verification email sent."),
        description: t("Check your inbox and spam folder."),
      });
    } catch (error) {
      setResendState("idle");
      toast.push({
        tone: "error",
        title: t("Could not send the verification email."),
        description:
          error instanceof Error ? error.message : t("Please try again."),
      });
    }
  }

  return (
    <RedirectIfAuthenticated>
      <AuthShell
      title={t("Sign in")}
      subtitle={t(
        "Manage today's queue, your services and your booking link.",
      )}
      footer={
        <span className="block text-ink-500">
          {t("New to bookbarber.lk?")}{" "}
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

          {needsConfirmation ? (
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={onResendVerification}
              loading={resendState === "sending"}
              disabled={resendState === "sent"}
            >
              {resendState === "sent"
                ? t("Verification email sent")
                : t("Resend verification email")}
            </Button>
          ) : null}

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
    </RedirectIfAuthenticated>
  );
}
