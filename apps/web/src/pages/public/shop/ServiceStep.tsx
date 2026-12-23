import { useState } from "react";
import { Button, Field, Textarea } from "../../../components/ui";
import { CheckIcon, ScissorsIcon } from "../../../components/icons";
import { formatDuration, formatMoney } from "../../../lib/format";
import { useI18n } from "../../../lib/i18n";
import type { PublicShop } from "@barberbook/shared";
import { BarberAvatar } from "./BarberAvatar";
import type { ShopBooking } from "./useShopBooking";

export function ServiceStep({
  shop,
  booking,
}: {
  shop: PublicShop;
  booking: ShopBooking;
}) {
  const { t } = useI18n();
  const [showOtherNote, setShowOtherNote] = useState(
    () => Boolean(booking.form.getValues("customerNote")?.trim()),
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-ink-900">
          {t("Our services")}
        </p>
        <ul className="mt-2 divide-y divide-ink-100 rounded-2xl border border-ink-200/80 bg-ink-50/30 px-4">
          {shop.services.map((entry) => (
            <li
              key={entry.id}
              className="flex items-baseline justify-between gap-4 py-2.5 text-sm"
            >
              <span className="min-w-0">
                <span className="font-medium text-ink-900">{entry.name}</span>
                <span className="ml-2 text-xs text-ink-500">
                  · {formatDuration(entry.durationMinutes)}
                </span>
              </span>
              <span className="shrink-0 font-medium tabular-nums text-ink-700">
                {formatMoney(entry.totalCents, shop.currency)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowOtherNote((open) => !open)}
            className={
              showOtherNote
                ? "inline-flex items-center gap-2 rounded-xl border border-brand-400 bg-brand-50/50 px-3.5 py-2 text-sm font-medium text-ink-900"
                : "inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-paper px-3.5 py-2 text-sm font-medium text-ink-800 transition hover:border-ink-300"
            }
          >
            {t("Other")}
            <span className="text-xs font-normal text-ink-500">
              {t("(optional note)")}
            </span>
          </button>

          {showOtherNote ? (
            <div className="mt-3">
              <Field label={t("Note for the barber")} hint={t("Optional")}>
                <Textarea
                  rows={2}
                  placeholder={t("Anything we should know?")}
                  {...booking.form.register("customerNote")}
                />
              </Field>
            </div>
          ) : null}
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold text-ink-900">
          {t("2. Choose a barber")}{" "}
          <span className="font-normal text-ink-400">{t("(optional)")}</span>
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => booking.selectStaff(null)}
            className={
              booking.staffId === null
                ? "flex flex-col items-center gap-2 rounded-xl border border-brand-400 bg-brand-50/50 px-2 py-3"
                : "flex flex-col items-center gap-2 rounded-xl border border-ink-200 bg-paper px-2 py-3 transition hover:border-ink-300"
            }
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink-100 text-ink-500">
              <ScissorsIcon size={22} />
            </span>
            <span className="text-sm font-medium">{t("Any barber")}</span>
          </button>
          {booking.selectableStaff.map((barber, index) => {
            const selected = booking.staffId === barber.id;
            return (
              <button
                key={barber.id}
                type="button"
                onClick={() => booking.selectStaff(barber.id)}
                className={
                  selected
                    ? "flex flex-col items-center gap-2 rounded-xl border border-brand-400 bg-brand-50/50 px-2 py-3"
                    : "flex flex-col items-center gap-2 rounded-xl border border-ink-200 bg-paper px-2 py-3 transition hover:border-ink-300"
                }
              >
                <span className="relative">
                  <BarberAvatar barber={barber} index={index} size={56} />
                  {selected ? (
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full accent-bg ring-2 ring-paper">
                      <CheckIcon size={12} />
                    </span>
                  ) : null}
                </span>
                <span className="w-full truncate text-center text-sm font-medium">
                  {barber.displayName}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <Button
          variant="accent"
          onClick={booking.nextFromStepOne}
          disabled={!booking.serviceId}
        >
          {t("Choose a time")} <ChevronRightIcon size={16} />
        </Button>
      </div>
    </div>
  );
}

function ChevronRightIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
