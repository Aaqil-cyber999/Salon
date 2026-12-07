import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../../lib/auth";
import { Button, Card, ErrorState, Field, Input } from "../../components/ui";
import { CheckIcon } from "../../components/icons";
import { AuthShell } from "./AuthShell";

const schema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name.").max(80),
    email: z.string().trim().email("Enter your email address."),
    password: z.string().min(8, "Use at least 8 characters."),
    confirm: z.string(),
  })
  .refine((values) => values.password === values.confirm, {
    path: ["confirm"],
    message: "Passwords do not match.",
  });

type FormValues = z.infer<typeof schema>;

export default function SignupPage() {
  const { configured, signUp } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: "", email: "", password: "", confirm: "" },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      const result = await signUp(values.email, values.password, values.fullName);
      if (result.needsConfirmation) {
        setNeedsConfirmation(true);
        return;
      }
      navigate("/onboarding", { replace: true });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not sign up.");
    }
  }

  if (needsConfirmation) {
    return (
      <AuthShell
        title="Check your inbox"
        subtitle="Confirm your email address to finish creating your account."
      >
        <Card className="border-brand-200 bg-brand-50/60 p-5 text-sm text-brand-800">
          <div className="flex items-start gap-3">
            <CheckIcon size={18} className="mt-0.5 shrink-0" />
            <p>
              We sent a confirmation link to{" "}
              <span className="font-semibold">{form.getValues("email")}</span>.
              Open it, then sign in.
            </p>
          </div>
        </Card>
        <Link
          to="/login"
          className="mt-5 inline-flex text-sm font-semibold text-brand-700 underline underline-offset-4"
        >
          Go to sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Set up your barbershop in a few minutes. No card required."
      footer={
        <span className="text-ink-500">
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-semibold text-brand-700 underline underline-offset-4"
          >
            Sign in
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
            label="Full name"
            error={form.formState.errors.fullName?.message}
            required
          >
            <Input
              autoComplete="name"
              placeholder="Amara Fernando"
              {...form.register("fullName")}
            />
          </Field>

          <Field
            label="Email"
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
            hint="At least 8 characters"
            error={form.formState.errors.password?.message}
            required
          >
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              {...form.register("password")}
            />
          </Field>

          <Field
            label="Confirm password"
            error={form.formState.errors.confirm?.message}
            required
          >
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              {...form.register("confirm")}
            />
          </Field>

          <Button
            type="submit"
            variant="accent"
            className="w-full"
            loading={form.formState.isSubmitting}
            disabled={!configured}
          >
            Create account
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
