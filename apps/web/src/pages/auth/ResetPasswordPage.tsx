import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../../lib/auth";
import { Button, ErrorState, Field, Input, useToast } from "../../components/ui";
import { AuthShell } from "./AuthShell";

const schema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters."),
    confirm: z.string(),
  })
  .refine((values) => values.password === values.confirm, {
    path: ["confirm"],
    message: "Passwords do not match.",
  });

type FormValues = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const { configured, session, loading, updatePassword } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirm: "" },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      await updatePassword(values.password);
      toast.push({ tone: "success", title: "Password updated." });
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not update the password.");
    }
  }

  const missingSession = configured && !loading && !session;

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Pick something you have not used before."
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
      ) : missingSession ? (
        <ErrorState message="This reset link is invalid or has expired. Request a new link from the sign-in page." />
      ) : (
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          {formError ? <ErrorState message={formError} /> : null}
          <Field
            label="New password"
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
            label="Confirm new password"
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
          >
            Save password
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
