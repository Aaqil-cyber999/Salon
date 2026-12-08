import { Card, Field, Input, Toggle } from "../../../components/ui";
import type { SettingsDraft } from "./draft";

export function CustomerChangesCard({
  draft,
  update,
}: {
  draft: SettingsDraft;
  update: (patch: Partial<SettingsDraft>) => void;
}) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-ink-900">Customer changes</h2>
      <div className="mt-1 divide-y divide-ink-100">
        <div>
          <Toggle
            checked={draft.allowCustomerCancel}
            onChange={(value) => update({ allowCustomerCancel: value })}
            label="Allow online cancellation"
            description="Customers with a booking link can cancel themselves."
          />
          {draft.allowCustomerCancel ? (
            <div className="pb-3">
              <Field label="Cancel at least" hint="Minutes before the appointment">
                <Input
                  type="number"
                  min={0}
                  step={30}
                  value={draft.cancelCutoffMinutes}
                  onChange={(event) =>
                    update({ cancelCutoffMinutes: event.target.value })
                  }
                />
              </Field>
            </div>
          ) : null}
        </div>
        <div>
          <Toggle
            checked={draft.allowCustomerReschedule}
            onChange={(value) => update({ allowCustomerReschedule: value })}
            label="Allow online rescheduling"
            description="Customers can move a booking to another open slot."
          />
          {draft.allowCustomerReschedule ? (
            <div className="pb-3">
              <Field label="Reschedule at least" hint="Minutes before the appointment">
                <Input
                  type="number"
                  min={0}
                  step={30}
                  value={draft.rescheduleCutoffMinutes}
                  onChange={(event) =>
                    update({ rescheduleCutoffMinutes: event.target.value })
                  }
                />
              </Field>
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
