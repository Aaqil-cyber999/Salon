import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { normalizeSriLankanPhone } from "@barberbook/shared";
import { ApiError } from "../../lib/api";
import { publicApi, staticSupabaseMode } from "../../lib/public-api";
import { saveManageToken } from "../../lib/manage-tokens";
import { formatLongDate, formatTime } from "../../lib/format";
import { Logo } from "../../components/brand";
import { BackLink } from "../../components/back-link";
import { LanguageSwitcher } from "../../components/language-switcher";
import { useI18n } from "../../lib/i18n";
import { Turnstile } from "../../components/Turnstile";
import { PhoneOtpVerification } from "../../components/PhoneOtpVerification";
import { Button, Card, ErrorState, Field, Input } from "../../components/ui";
import { ClockIcon, LockIcon } from "../../components/icons";
import type { PhoneLookupItem } from "../../types";

/* Phone-only lookup is read-only. Opening a booking needs the reference from
 * the confirmation, so anyone who only knows the number cannot manage it. */
function normalizeReference(value: string | undefined): string | null {
  if (!value) return null;
  let reference = value.trim().toUpperCase().replace(/\s+/g, "");
  if (/^[A-Z0-9]{6}$/.test(reference)) reference = `BK-${reference}`;
  return /^BK-[A-Z0-9]{6}$/.test(reference) ? reference : null;
}

const schema = z.object({
  phone: z
    .string()
    .trim()
    .refine(
      (value) => normalizeSriLankanPhone(value) !== null,
      "Enter the phone number used for the booking.",
    ),
  reference: z
    .string()
    .optional()
    .refine(
      (value) => !value?.trim() || normalizeReference(value) !== null,
      "Enter a booking reference like BK-7F3K9Q.",
    ),
});

type FormValues = z.input<typeof schema>;

export default function FindBookingPage() {
  const { t } = useI18n();
  const maybeT = (message?: string) => (message ? t(message) : undefined);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const [results, setResults] = useState<PhoneLookupItem[] | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [phoneVerifiedToken, setPhoneVerifiedToken] = useState<string | null>(
    null,
  );

  const form = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      phone: params.get("phone") ?? "",
      reference: "",
    },
  });

  const phoneValue = form.watch("phone");

  async function onSubmit(values: z.output<typeof schema>) {
    setFormError(null);
    setResults(null);
    try {
      const reference = normalizeReference(values.reference);
      if (reference) {
        const response = await publicApi.lookupBookingByPhone(
          values.phone,
          reference,
          turnstileToken,
          phoneVerifiedToken ?? undefined,
        );
        saveManageToken(response.booking.shop.slug, response.manageToken);
        navigate(`/b/${response.manageToken}`, { replace: true });
        return;
      }

      const response = await publicApi.lookupBookingsByPhone(
        values.phone,
        turnstileToken,
        phoneVerifiedToken ?? undefined,
      );
      if (response.bookings.length === 0) {
        setFormError(
          t(
            "We could not find a booking with that phone number. Check the number and try again.",
          ),
        );
        return;
      }
      setResults(response.bookings);
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : t("We could not find that booking. Check the number and try again."),
      );
    } finally {
      setTurnstileToken(undefined);
      setTurnstileKey((key) => key + 1);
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
            "Enter the phone number you booked with. We will show your appointments and open the one you need.",
          )}
        </p>

        <Card className="mt-6 p-5 sm:p-6">
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            {formError ? <ErrorState message={formError} /> : null}

            <Field
              label={t("Phone number")}
              hint={t("Used for the booking")}
              error={maybeT(form.formState.errors.phone?.message)}
              required
            >
              <Input
                inputMode="tel"
                autoComplete="tel"
                autoFocus
                placeholder="077 123 4567"
                {...form.register("phone")}
              />
            </Field>

            <PhoneOtpVerification
              phone={phoneValue}
              purpose="lookup"
              verifiedToken={phoneVerifiedToken}
              onVerified={setPhoneVerifiedToken}
            />

            <Field
              label={t("Booking reference")}
              hint={t("From your confirmation. Needed to open and change a booking.")}
              error={maybeT(form.formState.errors.reference?.message)}
            >
              <Input
                autoComplete="off"
                spellCheck={false}
                placeholder="BK-7F3K9Q"
                {...form.register("reference")}
              />
            </Field>

            {/* Lookup on the static build is rate-limited in the database but
              * has no captcha yet, so the widget would mislead. */}
            {staticSupabaseMode ? null : (
              <Turnstile onToken={setTurnstileToken} resetKey={turnstileKey} />
            )}

            <Button
              type="submit"
              variant="accent"
              className="w-full"
              loading={form.formState.isSubmitting}
              disabled={!phoneVerifiedToken}
            >
              {t("Find my booking")}
            </Button>
          </form>
        </Card>

        {results ? (
          <section className="mt-5">
            <h2 className="px-1 text-sm font-semibold text-ink-900">
              {t("Bookings found")}
            </h2>
            <Card className="mt-2 divide-y divide-ink-100 p-0">
              {results.map((item, index) => (
                <div
                  key={`${item.shopSlug}-${item.startsAt}-${index}`}
                  className="px-5 py-4"
                >
                  <p className="truncate text-sm font-semibold text-ink-900">
                    {item.shopName}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-ink-500">
                    {item.serviceName} ·{" "}
                    {formatLongDate(item.startsAt, item.timezone)} ·{" "}
                    {formatTime(item.startsAt, item.timezone)}
                  </p>
                  <p className="mt-1 text-[11px] uppercase tracking-wide text-ink-400">
                    {t(item.status)}
                  </p>
                </div>
              ))}
            </Card>
            <p className="mt-3 px-1 text-xs leading-relaxed text-ink-500">
              {t(
                "To open and change a booking, enter its reference from the confirmation and search again.",
              )}
            </p>
          </section>
        ) : null}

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
              "Anyone who knows this phone number can see these appointment times. Opening or changing a booking also needs its reference.",
            )}
          </p>
        </div>
      </main>
    </div>
  );
}
