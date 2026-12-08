import {
  Badge,
  Button,
  Field,
  Input,
  Sheet,
  Toggle,
} from "../../../components/ui";
import { cn } from "../../../lib/cn";
import type { StaffEditor } from "./useStaffEditor";

export function StaffSheet({ editor }: { editor: StaffEditor }) {
  const { draft, setDraft, save, serviceList } = editor;

  return (
    <Sheet
      open={draft !== null}
      onClose={() => setDraft(null)}
      title={draft?.id ? "Edit barber" : "Add a barber"}
      description="Customers can choose this person, or pick any barber."
      footer={
        draft ? (
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button
              variant="accent"
              loading={save.isPending}
              onClick={() => save.mutate(draft)}
            >
              Save barber
            </Button>
          </div>
        ) : null
      }
    >
      {draft ? (
        <div className="space-y-4">
          <Field label="Display name" required>
            <Input
              placeholder="Nuwan"
              value={draft.displayName}
              onChange={(event) =>
                setDraft({ ...draft, displayName: event.target.value })
              }
            />
          </Field>
          <Field label="Photo URL" hint="Optional">
            <Input
              type="url"
              placeholder="https://…"
              value={draft.photoUrl}
              onChange={(event) =>
                setDraft({ ...draft, photoUrl: event.target.value })
              }
            />
          </Field>

          <div>
            <p className="text-sm font-medium text-ink-800">Services</p>
            <p className="mt-0.5 text-xs text-ink-500">
              Leave everything unticked to let this barber take every service.
            </p>
            <div className="mt-2 grid gap-1.5">
              {serviceList.map((service) => {
                const checked = draft.serviceIds.includes(service.id);
                return (
                  <label
                    key={service.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition",
                      checked
                        ? "border-brand-300 bg-brand-50/50"
                        : "border-ink-200 bg-paper hover:border-ink-300",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-ink-300 accent-brand-600"
                      checked={checked}
                      onChange={(event) => {
                        const next = event.target.checked
                          ? [...draft.serviceIds, service.id]
                          : draft.serviceIds.filter((id) => id !== service.id);
                        setDraft({ ...draft, serviceIds: next });
                      }}
                    />
                    <span className="flex-1">
                      <span className="block font-medium text-ink-900">
                        {service.name}
                      </span>
                      <span className="block text-xs text-ink-400">
                        {service.durationMinutes} min
                      </span>
                    </span>
                    {!service.isActive ? <Badge tone="neutral">Hidden</Badge> : null}
                  </label>
                );
              })}
              {serviceList.length === 0 ? (
                <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-500">
                  Add services first, then come back to assign them.
                </p>
              ) : null}
            </div>
          </div>

          <div className="rounded-xl border border-ink-100 px-3.5">
            <Toggle
              checked={draft.isActive}
              onChange={(value) => setDraft({ ...draft, isActive: value })}
              label="Taking bookings"
              description="Inactive barbers stay on past bookings but are removed from the booking page."
            />
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
