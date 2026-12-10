import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { normalizeSriLankanPhone } from "@barberbook/shared";
import { ApiError } from "../../lib/api";
import { publicApi, staticSupabaseMode } from "../../lib/public-api";
import { saveManageToken } from "../../lib/manage-tokens";
import { Logo } from "../../components/brand";
import { BackLink } from "../../components/back-link";
import { LanguageSwitcher } from "../../components/language-switcher";
import { useI18n } from "../../lib/i18n";
import { Turnstile } from "../../components/Turnstile";
import { Button, Card, ErrorState, Field, Input } from "../../components/ui";
import { ClockIcon, LockIcon } from "../../components/icons";

const schema = z.object({
  slug: z
    .string()
    .trim()
    .min(3, "Enter the shop link.")
    .transform((value) =>
      value
        .toLowerCase()
        .replace(/^https?:\/\/[^/]+\//, "")
        .replace(/^s\//, "")
        .replace(/\/+$/, ""),
    ),
  reference: z.string().trim().min(4, "Enter your booking reference.").max(20),
  phone: z
    .string()
    .trim()
    .refine(
      (value) => normalizeSriLankanPhone(value) !== null,
      "Enter the phone number used for the booking.",
    ),
});

type FormValues = z.input<typeof schema>;

export default function FindBookingPage() {
  const { t } = useI18n();
  const maybeT = (message?: string) => (message ? t(message) : undefined);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [turnstileKey, setTurnstileKey] = useState(0);

  const form = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      slug: params.get("shop") ?? "",
      reference: params.get("reference") ?? "",
      phone: "",
    },
  });

  async function onSubmit(values: z.output<typeof schema>) {
    setFormError(null);
    try {
      const response = await publicApi.lookupBooking(
        values.slug,
        values.reference,
        values.phone,
      );
      saveManageToken(values.slug, response.manageToken);
      navigate(`/b/${response.manageToken}`, { replace: true });
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : t("We could not find that booking. Check the details and try again."),
      );
      if (error instanceof ApiError && error.code === "turnstile_failed") {
        setTurnstileKey((key) => key + 1);
      }
    }
  }

  useEffect(() => {
    document.title = `${t("Find your booking")} · bookbarber.lk`;
    return () => {
      document.title = "bookbarber.lk";
    };
  }, [t]);

  return (
    <div className="min-h-screen">
      <header className="safe-top border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Logo />
          <LanguageSwitcher compact />
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-8 sm:py-12">
        <BackLink />

        <h1 className="mt-4 text-3xl font-semibold text-ink-950">
          {t("Find your booking")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">
          {t(
            "Enter the shop link and the details you booked with. We will open your booking page where you can cancel or pick a new time.",
          )}
        </p>

        <Card className="mt-6 p-5 sm:p-6">
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            {formError ? <ErrorState message={formError} /> : null}

            <Field
              label={t("Shop link")}
              hint={t("The part after /shop/")}
              error={maybeT(form.formState.errors.slug?.message)}
              required
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-400">
                  /shop/
                </span>
                <Input
                  className="pl-9"
                  placeholder="ceylon-fade"
                  autoCapitalize="none"
                  autoCorrect="off"
                  {...form.register("slug")}
                />
              </div>
            </Field>

            <Field
              label={t("Booking reference")}
              hint={t("Looks like BK-ABC123")}
              error={maybeT(form.formState.errors.reference?.message)}
              required
            >
              <Input
                placeholder="BK-ABC123"
                autoCapitalize="characters"
                {...form.register("reference")}
              />
            </Field>

            <Field
              label={t("Phone number")}
              hint={t("Used for the booking")}
              error={maybeT(form.formState.errors.phone?.message)}
              required
            >
              <Input
                inputMode="tel"
                autoComplete="tel"
                placeholder="077 123 4567"
                {...form.register("phone")}
              />
            </Field>

            {/* Lookup on the static build has no server-side check yet, so the
              * widget would mislead without protecting anything. */}
            {staticSupabaseMode ? null : (
              <Turnstile onToken={setTurnstileToken} resetKey={turnstileKey} />
            )}

            <Button
              type="submit"
              variant="accent"
              className="w-full"
              loading={form.formState.isSubmitting}
            >
              {t("Find my booking")}
            </Button>
          </form>
        </Card>

        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-ink-100 bg-paper/60 p-4 text-xs leading-relaxed text-ink-500">
          <ClockIcon size={16} className="mt-0.5 shrink-0 text-ink-400" />
          <p>
            {t(
              "Your booking link is the easiest way back. If you saved it, open it directly. Booking links expire 30 days after the appointment.",
            )}
          </p>
        </div>

        <div className="mt-3 flex items-start gap-3 rounded-2xl border border-ink-100 bg-paper/60 p-4 text-xs leading-relaxed text-ink-500">
          <LockIcon size={16} className="mt-0.5 shrink-0 text-ink-400" />
          <p>
            {t(
              "We only show a booking when the reference and phone number match. The shop never sees this search.",
            )}
          </p>
        </div>
      </main>
    </div>
  );
}
