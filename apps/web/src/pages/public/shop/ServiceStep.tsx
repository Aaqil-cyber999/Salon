import { Button } from "../../../components/ui";
import { CheckIcon } from "../../../components/icons";
import { formatDuration, formatMoney } from "../../../lib/format";
import type { PublicShop } from "@barberbook/shared";
import type { ShopBooking } from "./useShopBooking";

export function ServiceStep({
  shop,
  booking,
}: {
  shop: PublicShop;
  booking: ShopBooking;
}) {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-ink-900">1. Pick a service</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {shop.services.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => booking.selectService(entry.id)}
              className={
                entry.id === booking.serviceId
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
              {entry.id === booking.serviceId ? (
                <span className="flex h-5 w-5 items-center justify-center rounded-full accent-bg">
                  <CheckIcon size={13} />
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold text-ink-900">
          2. Choose a barber{" "}
          <span className="font-normal text-ink-400">(optional)</span>
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => booking.selectStaff(null)}
            className={
              booking.staffId === null
                ? "rounded-xl border border-brand-400 bg-brand-50/50 px-3 py-2.5 text-sm font-medium"
                : "rounded-xl border border-ink-200 bg-paper px-3 py-2.5 text-sm transition hover:border-ink-300"
            }
          >
            Any barber
          </button>
          {booking.selectableStaff.map((barber) => (
            <button
              key={barber.id}
              type="button"
              onClick={() => booking.selectStaff(barber.id)}
              className={
                booking.staffId === barber.id
                  ? "truncate rounded-xl border border-brand-400 bg-brand-50/50 px-3 py-2.5 text-sm font-medium"
                  : "truncate rounded-xl border border-ink-200 bg-paper px-3 py-2.5 text-sm transition hover:border-ink-300"
              }
            >
              {barber.displayName}
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <Button
          variant="accent"
          onClick={booking.nextFromStepOne}
          disabled={!booking.serviceId}
        >
          Choose a time <ChevronRightIcon size={16} />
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
