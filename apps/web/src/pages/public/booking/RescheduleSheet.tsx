import type { AvailabilitySlot } from "@barberbook/shared";
import { DateStrip, TimeSlotGrid } from "../../../components/booking-controls";
import { Button, Sheet, Skeleton } from "../../../components/ui";
import { formatLongDate, formatTime } from "../../../lib/format";
import { useI18n } from "../../../lib/i18n";
import type { BookingResponse } from "../../../types";

export function RescheduleSheet({
  open,
  booking,
  timeZone,
  dates,
  date,
  available,
  daysLoading,
  daysFetching,
  slots,
  slotsLoading,
  slot,
  onSelectDate,
  onSelectSlot,
  onClose,
  onConfirm,
  loading,
}: {
  open: boolean;
  booking: BookingResponse["booking"];
  timeZone: string;
  dates: string[];
  date: string;
  available?: Set<string>;
  daysLoading: boolean;
  daysFetching: boolean;
  slots: AvailabilitySlot[];
  slotsLoading: boolean;
  slot: string | null;
  onSelectDate: (date: string) => void;
  onSelectSlot: (slot: string) => void;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
}) {
  const { t } = useI18n();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("Pick a new time")}
      description={t("Currently {date} at {time}", {
        date: formatLongDate(booking.startsAt, timeZone),
        time: formatTime(booking.startsAt, timeZone),
      })}
      size="lg"
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {t("Back")}
          </Button>
          <Button
            variant="accent"
            className="flex-1"
            disabled={!slot}
            loading={loading}
            onClick={onConfirm}
          >
            {t("Confirm new time")}
          </Button>
        </div>
      }
    >
      {daysLoading ? (
        <div className="flex gap-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-[72px] w-[68px] shrink-0" />
          ))}
        </div>
      ) : (
        <DateStrip
          dates={dates}
          selected={date}
          onSelect={onSelectDate}
          available={available}
          loading={daysFetching}
        />
      )}

      <div className="mt-4">
        {slotsLoading ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="h-11" />
            ))}
          </div>
        ) : slots.length ? (
          <TimeSlotGrid
            slots={slots}
            selected={slot}
            onSelect={onSelectSlot}
            timeZone={timeZone}
          />
        ) : (
          <p className="rounded-xl bg-ink-50 px-4 py-6 text-center text-sm text-ink-500">
            {t("No open times on this day. Try another date above.")}
          </p>
        )}
      </div>
    </Sheet>
  );
}
