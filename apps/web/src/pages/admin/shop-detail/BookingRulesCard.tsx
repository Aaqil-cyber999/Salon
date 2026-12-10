import { SLOT_INTERVAL_OPTIONS, type FeePolicy } from "@barberbook/shared";
import type { SettingsRecord } from "../../../types";
import { Button, Card, Field, Input, Select, Toggle } from "../../../components/ui";
import { useAdminShopSettings } from "./useAdminShopSettings";

export function BookingRulesCard({
  shopId,
  settings,
}: {
  shopId: string;
  settings: SettingsRecord;
}) {
  const { draft, update, save } = useAdminShopSettings(shopId, settings);

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-900">Booking rules</h2>
          <p className="mt-0.5 text-xs text-ink-500">
            Platform admins can override every rule for this shop.
          </p>
        </div>
      </div>

      <form
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Confirmation">
            <Select
              value={draft.bookingMode}
              onChange={(event) =>
                update({ bookingMode: event.target.value as "auto" | "approval" })
              }
            >
              <option value="auto">Instant confirmation</option>
              <option value="approval">Owner approves each request</option>
            </Select>
          </Field>

          <Field label="Slot interval">
            <Select
              value={draft.slotIntervalMinutes}
              onChange={(event) =>
                update({ slotIntervalMinutes: event.target.value })
              }
            >
              {SLOT_INTERVAL_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} minutes
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Notice required" hint="Minutes">
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={1440}
              value={draft.minNoticeMinutes}
              onChange={(event) => update({ minNoticeMinutes: event.target.value })}
            />
          </Field>

          <Field label="Book ahead" hint="Days">
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              value={draft.maxAdvanceDays}
              onChange={(event) => update({ maxAdvanceDays: event.target.value })}
            />
          </Field>

          <Field label="Buffer after service" hint="Minutes">
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={240}
              value={draft.bufferMinutes}
              onChange={(event) => update({ bufferMinutes: event.target.value })}
            />
          </Field>

          <Field label="Appointment fee" hint="LKR">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={draft.appointmentFee}
              onChange={(event) => update({ appointmentFee: event.target.value })}
            />
          </Field>

          <Field label="Fee policy">
            <Select
              value={draft.feePolicy}
              onChange={(event) =>
                update({ feePolicy: event.target.value as FeePolicy })
              }
            >
              <option value="unspecified">No policy stated</option>
              <option value="refundable">Refundable</option>
              <option value="non_refundable">Non-refundable</option>
              <option value="custom">Custom</option>
            </Select>
          </Field>

          <Field label="Fee policy note" hint="Optional">
            <Input
              value={draft.feePolicyText}
              maxLength={600}
              placeholder="Shown to customers"
              onChange={(event) => update({ feePolicyText: event.target.value })}
            />
          </Field>

          <Field label="Max active bookings per phone">
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={10}
              value={draft.maxActiveBookingsPerPhone}
              onChange={(event) =>
                update({ maxActiveBookingsPerPhone: event.target.value })
              }
            />
          </Field>

          <Field label="Customer cancel cutoff" hint="Minutes before">
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={20160}
              value={draft.cancelCutoffMinutes}
              onChange={(event) =>
                update({ cancelCutoffMinutes: event.target.value })
              }
            />
          </Field>

          <Field label="Customer reschedule cutoff" hint="Minutes before">
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={20160}
              value={draft.rescheduleCutoffMinutes}
              onChange={(event) =>
                update({ rescheduleCutoffMinutes: event.target.value })
              }
            />
          </Field>
        </div>

        <div className="space-y-1 border-t border-ink-100 pt-3">
          <Toggle
            checked={draft.allowWalkIns}
            onChange={(value) => update({ allowWalkIns: value })}
            label="Accept walk-ins"
            description="Off = walk-ins are refused, the public Live queue hides its join button and QR tickets fail; only appointments are accepted."
          />
          <Toggle
            checked={draft.allowCustomerCancel}
            onChange={(value) => update({ allowCustomerCancel: value })}
            label="Customers can cancel online"
            description="Uses the cancel cutoff above."
          />
          <Toggle
            checked={draft.allowCustomerReschedule}
            onChange={(value) => update({ allowCustomerReschedule: value })}
            label="Customers can reschedule online"
            description="Uses the reschedule cutoff above."
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="accent" loading={save.isPending}>
            Save booking rules
          </Button>
        </div>
      </form>
    </Card>
  );
}
