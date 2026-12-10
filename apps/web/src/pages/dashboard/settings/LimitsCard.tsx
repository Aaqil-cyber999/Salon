import { Card, Field, Input, Toggle } from "../../../components/ui";
import type { SettingsDraft } from "./draft";

export function LimitsCard({
  draft,
  update,
}: {
  draft: SettingsDraft;
  update: (patch: Partial<SettingsDraft>) => void;
}) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-ink-900">Limits & walk-ins</h2>
      <div className="mt-3">
        <Field
          label="Active bookings per phone"
          hint="Prevents one customer filling the book"
        >
          <Input
            type="number"
            min={1}
            max={10}
            value={draft.maxActiveBookingsPerPhone}
            onChange={(event) =>
              update({ maxActiveBookingsPerPhone: event.target.value })
            }
          />
        </Field>
      </div>
      <div className="mt-3 border-t border-ink-100 pt-3">
        <Toggle
          checked={draft.allowWalkIns}
          onChange={(value) => update({ allowWalkIns: value })}
          label="Accept walk-ins"
          description="Let customers join today's live queue from your public page or the counter QR and get a W-### ticket. Off hides the join button and refuses new walk-ins."
        />
      </div>
    </Card>
  );
}
