import type { PublicShop } from "@barberbook/shared";
import { Turnstile } from "../../../components/Turnstile";
import { PhoneOtpVerification } from "../../../components/PhoneOtpVerification";
import {
  Button,
  Field,
  Input,
  Textarea,
} from "../../../components/ui";
import { CheckIcon, ChevronLeftIcon } from "../../../components/icons";
import {
  formatDuration,
  formatMoney,
  formatTime,
} from "../../../lib/format";
import { useI18n } from "../../../lib/i18n";
import type { ShopBooking } from "./useShopBooking";

export function DetailsStep({
  shop,
  booking,
}: {
  shop: PublicShop;
  booking: ShopBooking;
}) {
  const { t } = useI18n();
  const { service, slot, form, create } = booking;
  if (!service || !slot) return null;
  const phoneValue = form.watch("customerPhone");

  const barber = booking.staffId
    ? shop.staff.find((entry) => entry.id === booking.staffId)?.displayName
    : null;

  return (
    <form
      id="booking-details-form"
      className="space-y-5"
      onSubmit={form.handleSubmit((values) => create.mutate(values))}
    >
      <div className="rounded-xl accent-soft p-3.5 text-sm">
        <p className="font-semibold text-ink-900">
          {service.name}
          <span className="font-normal text-ink-500">
            {" "}· {formatDuration(service.durationMinutes)}
          </span>
        </p>
        <p className="mt-1 text-ink-700">
          {new Date(slot).toLocaleDateString("en-LK", {
            timeZone: shop.timezone,
            weekday: "long",
            day: "numeric",
            month: "long",
          })}{" "}
          at {formatTime(slot, shop.timezone)}
          {barber ? ` with ${barber}` : ""}
        </p>
        <button
          type="button"
          onClick={() => booking.setStep(2)}
          className="mt-1.5 text-xs font-semibold accent-text underline underline-offset-2"
        >
          {t("Change time")}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label={t("Your name")}
          error={form.formState.errors.customerName?.message}
          required
        >
          <Input
            autoComplete="name"
            placeholder="Amara Fernando"
            {...form.register("customerName")}
          />
        </Field>
        <Field
          label={t("Phone number")}
          hint={t("Sri Lankan mobile")}
          error={form.formState.errors.customerPhone?.message}
          required
        >
          <Input
            autoComplete="tel"
            inputMode="tel"
            placeholder="077 123 4567"
            {...form.register("customerPhone")}
          />
        </Field>
      </div>

      <PhoneOtpVerification
        phone={phoneValue}
        purpose="booking"
        verifiedToken={booking.phoneVerifiedToken}
        onVerified={booking.setPhoneVerifiedToken}
      />

      <Field
        label={t("Email")}
        hint={t("Optional — for your confirmation email")}
        error={form.formState.errors.customerEmail?.message}
      >
        <Input
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          {...form.register("customerEmail")}
        />
      </Field>

      <Field
        label={t("Note for the barber")}
        hint={t("Optional")}
        error={form.formState.errors.customerNote?.message}
      >
        <Textarea
          rows={2}
          placeholder="Anything we should know?"
          {...form.register("customerNote")}
        />
      </Field>

      <div className="rounded-xl border border-ink-200 p-4">
        <div className="flex items-center justify-between text-sm text-ink-600">
          <span>{service.name}</span>
          <span className="tabular-nums">
            {formatMoney(service.priceCents, shop.currency)}
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-sm text-ink-600">
          <span>{t("Appointment fee")}</span>
          <span className="tabular-nums">
            {service.appointmentFeeCents === 0
              ? t("Free")
              : formatMoney(service.appointmentFeeCents, shop.currency)}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-ink-100 pt-3 text-base font-semibold text-ink-950">
          <span>{t("Pay at the shop")}</span>
          <span className="tabular-nums">
            {formatMoney(service.totalCents, shop.currency)}
          </span>
        </div>
        {shop.feePolicyText ? (
          <p className="mt-2 text-xs leading-relaxed text-ink-500">
            {shop.feePolicyText}
          </p>
        ) : null}
      </div>

      <Turnstile
        onToken={booking.setTurnstileToken}
        resetKey={booking.turnstileKey}
      />

      <label className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-600">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 rounded border-ink-300 accent-brand-600"
          {...form.register("consent")}
        />
        <span>
          {t("I agree to the shop's booking and cancellation rules.")}{" "}
          {shop.allowCustomerCancel
            ? t("I can cancel online up to {cutoff} before my appointment.", {
                cutoff: formatDuration(shop.cancelCutoffMinutes),
              })
            : t("Online cancellation is not available; call the shop instead.")}
        </span>
      </label>
      {form.formState.errors.consent ? (
        <p className="text-xs text-danger-500">
          {form.formState.errors.consent.message}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={() => booking.setStep(2)}>
          <ChevronLeftIcon size={16} /> {t("Back")}
        </Button>
        <Button
          type="submit"
          variant="accent"
          loading={create.isPending}
          disabled={!booking.phoneVerifiedToken}
        >
          {create.isPending ? t("Confirming") : t("Confirm booking")}{" "}
          {create.isPending ? null : <CheckIcon size={16} />}
        </Button>
      </div>
    </form>
  );
}
