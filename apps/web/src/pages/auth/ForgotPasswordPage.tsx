import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../../lib/auth";
import { Button, Card, ErrorState, Field, Input } from "../../components/ui";
import { MailIcon } from "../../components/icons";
import { AuthShell } from "./AuthShell";

const schema = z.object({
  email: z.string().trim().email("Enter your email address."),
});

type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const { configured, resetPassword } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      await resetPassword(values.email);
      setSent(true);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not send the email.");
    }
  }

  if (sent) {
    return (
      <AuthShell
        title="Check your inbox"
        subtitle="If that email is registered, a password reset link is on its way."
      >
        <Card className="border-brand-200 bg-brand-50/60 p-5 text-sm text-brand-800">
          <div className="flex items-start gap-3">
            <MailIcon size={18} className="mt-0.5 shrink-0" />
            <p>
              Open the link from your email to choose a new password. The link
              expires after a short while.
            </p>
          </div>
        </Card>
        <Link
          to="/login"
          className="mt-5 inline-flex text-sm font-semibold text-brand-700 underline underline-offset-4"
        >
          Back to sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email you use for bookbarber.lk and we will send a reset link."
      footer={
        <Link
          to="/login"
          className="font-semibold text-brand-700 underline underline-offset-4"
        >
          Back to sign in
        </Link>
      }
    >
      {!configured ? (
        <ErrorState message="Supabase auth is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the root .env file, then restart the dev server." />
      ) : (
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          {formError ? <ErrorState message={formError} /> : null}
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
          <Button
            type="submit"
            variant="accent"
            className="w-full"
            loading={form.formState.isSubmitting}
          >
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
