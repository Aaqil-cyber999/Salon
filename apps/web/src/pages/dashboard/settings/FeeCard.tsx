import { feePolicies, feePolicyLabels } from "@barberbook/shared";
import type { FeePolicy } from "@barberbook/shared";
import { Card, Field, Input, Select, Textarea } from "../../../components/ui";
import type { SettingsDraft } from "./draft";

export function FeeCard({
  draft,
  update,
}: {
  draft: SettingsDraft;
  update: (patch: Partial<SettingsDraft>) => void;
}) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-ink-900">Appointment fee</h2>
      <p className="mt-1 text-xs text-ink-500">
        This is added to the service price. Payment always happens at the shop.
      </p>
      <div className="mt-3 grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fee per appointment" hint="LKR, 0 for none">
            <Input
              type="number"
              min={0}
              step={50}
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
              {feePolicies.map((policy) => (
                <option key={policy} value={policy}>
                  {feePolicyLabels[policy]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Policy note" hint="Shown on the booking page">
          <Textarea
            rows={2}
            placeholder="The appointment fee is adjusted against the final bill."
            value={draft.feePolicyText}
            onChange={(event) => update({ feePolicyText: event.target.value })}
          />
        </Field>
      </div>
    </Card>
  );
}
