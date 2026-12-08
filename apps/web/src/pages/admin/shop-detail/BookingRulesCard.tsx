import type { SettingsRecord } from "../../../types";
import { Card } from "../../../components/ui";
import { Row } from "./ShopDetailsCard";

export function BookingRulesCard({ settings }: { settings: SettingsRecord }) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-ink-900">Booking rules</h2>
      <dl className="mt-3 space-y-2.5 text-sm">
        <Row
          label="Approval"
          value={
            settings.bookingMode === "auto"
              ? "Instant confirmation"
              : "Owner approves each request"
          }
        />
        <Row
          label="Slot interval"
          value={`${settings.slotIntervalMinutes} minutes`}
        />
        <Row
          label="Notice required"
          value={
            settings.minNoticeMinutes === 0
              ? "None"
              : `${settings.minNoticeMinutes} minutes`
          }
        />
        <Row label="Book ahead" value={`${settings.maxAdvanceDays} days`} />
        <Row label="Buffer" value={`${settings.bufferMinutes} minutes`} />
        <Row
          label="Customer cancel"
          value={
            settings.allowCustomerCancel
              ? `Allowed until ${settings.cancelCutoffMinutes} minutes before`
              : "Not allowed"
          }
        />
        <Row
          label="Customer reschedule"
          value={
            settings.allowCustomerReschedule
              ? `Allowed until ${settings.rescheduleCutoffMinutes} minutes before`
              : "Not allowed"
          }
        />
        <Row
          label="Fee policy"
          value={settings.feePolicyText || settings.feePolicy.replace(/_/g, " ")}
        />
      </dl>
    </Card>
  );
}
