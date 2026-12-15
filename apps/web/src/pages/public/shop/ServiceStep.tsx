import { Button, Field, Input } from "../../../components/ui";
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

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-ink-900">
          {t("1. Pick a service")}
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {shop.services.map((entry) => {
            const selected = !booking.otherSelected && entry.id === booking.serviceId;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => booking.selectService(entry.id)}
                className={
                  selected
                    ? "flex items-center justify-between rounded-xl border border-brand-400 bg-brand-50/50 px-3.5 py-3 text-left"
                    : "flex items-center justify-between rounded-xl border border-ink-200 bg-paper px-3.5 py-3 text-left transition hover:border-ink-300"
                }
              >
                <span>
                  <span className="block text-sm font-medium text-ink-900">
                    {entry.name}
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-500">
                    {formatDuration(entry.durationMinutes)} ·{" "}
                    {formatMoney(entry.totalCents, shop.currency)}
                  </span>
                </span>
                {selected ? (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full accent-bg">
                    <CheckIcon size={13} />
                  </span>
                ) : null}
              </button>
            );
          })}
          <button
            type="button"
            onClick={booking.selectOther}
            className={
              booking.otherSelected
                ? "flex items-center justify-between rounded-xl border border-brand-400 bg-brand-50/50 px-3.5 py-3 text-left"
                : "flex items-center justify-between rounded-xl border border-ink-200 bg-paper px-3.5 py-3 text-left transition hover:border-ink-300 active:scale-[0.99] motion-reduce:active:scale-100"
            }
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink-900">
                {t("Other")}
              </span>
              <span className="mt-0.5 block text-xs text-ink-500">
                {t("Tell the barber your preferred cut.")}
              </span>
            </span>
            {booking.otherSelected ? (
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full accent-bg">
                <CheckIcon size={13} />
              </span>
            ) : null}
          </button>
        </div>
        {booking.otherSelected ? (
          <div className="mt-3">
            <Field label={t("Preferred cut")} required>
              <Input
                value={booking.preferredCut}
                onChange={(event) => booking.setPreferredCut(event.target.value)}
                placeholder={t("e.g. Low fade with scissor trim on top")}
                maxLength={200}
              />
            </Field>
          </div>
        ) : null}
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
          disabled={
            !booking.serviceId ||
            (booking.otherSelected && booking.preferredCut.trim().length < 2)
          }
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
