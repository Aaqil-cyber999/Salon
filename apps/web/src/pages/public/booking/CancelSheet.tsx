import {
  Button,
  Field,
  Sheet,
  Textarea,
} from "../../../components/ui";
import { formatLongDate, formatTime } from "../../../lib/format";
import type { BookingResponse } from "../../../types";

export function CancelSheet({
  open,
  booking,
  timeZone,
  reason,
  onReasonChange,
  onClose,
  onConfirm,
  loading,
}: {
  open: boolean;
  booking: BookingResponse["booking"];
  timeZone: string;
  reason: string;
  onReasonChange: (reason: string) => void;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Cancel this booking?"
      description={`${booking.serviceName} · ${formatLongDate(booking.startsAt, timeZone)} at ${formatTime(booking.startsAt, timeZone)}`}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Keep booking
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            loading={loading}
            onClick={onConfirm}
          >
            Yes, cancel
          </Button>
        </div>
      }
    >
      <Field label="Reason" hint="Optional">
        <Textarea
          rows={3}
          placeholder="Let the shop know why (optional)"
          value={reason}
          onChange={(event) => onReasonChange(event.target.value)}
        />
      </Field>
      <p className="mt-3 text-xs text-ink-500">
        This cannot be undone. You can always book a new time afterwards.
      </p>
    </Sheet>
  );
}
