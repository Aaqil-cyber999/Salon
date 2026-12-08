import {
  bookingModeLabels,
  SLOT_INTERVAL_OPTIONS,
} from "@barberbook/shared";
import type { BookingMode } from "@barberbook/shared";
import { Card, Field, Input, Select } from "../../../components/ui";
import type { SettingsDraft } from "./draft";

export function ArrivalCard({
  draft,
  update,
}: {
  draft: SettingsDraft;
  update: (patch: Partial<SettingsDraft>) => void;
}) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-ink-900">How bookings arrive</h2>
      <div className="mt-3 grid gap-4">
        <Field label="Booking mode" hint={bookingModeLabels[draft.bookingMode]}>
          <Select
            value={draft.bookingMode}
            onChange={(event) =>
              update({ bookingMode: event.target.value as BookingMode })
            }
          >
            <option value="auto">Confirm instantly</option>
            <option value="approval">Approve each request</option>
          </Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Slot interval" hint="Minutes between start times">
            <Select
              value={draft.slotIntervalMinutes}
              onChange={(event) => update({ slotIntervalMinutes: event.target.value })}
            >
              {SLOT_INTERVAL_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option} minutes
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Buffer between bookings" hint="Minutes">
            <Input
              type="number"
              min={0}
              max={240}
              step={5}
              value={draft.bufferMinutes}
              onChange={(event) => update({ bufferMinutes: event.target.value })}
            />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Minimum notice" hint="Minutes before a slot">
            <Input
              type="number"
              min={0}
              max={1440}
              step={15}
              value={draft.minNoticeMinutes}
              onChange={(event) => update({ minNoticeMinutes: event.target.value })}
            />
          </Field>
          <Field label="Book ahead" hint="Days into the future">
            <Input
              type="number"
              min={1}
              max={365}
              value={draft.maxAdvanceDays}
              onChange={(event) => update({ maxAdvanceDays: event.target.value })}
            />
          </Field>
        </div>
      </div>
    </Card>
  );
}
