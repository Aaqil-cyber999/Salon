import {
  Button,
  Field,
  Input,
  Sheet,
  Textarea,
  Toggle,
} from "../../../components/ui";
import type { ServicesEditor } from "./useServicesEditor";

export function ServiceSheet({ editor }: { editor: ServicesEditor }) {
  const { draft, setDraft, save, remove, list, currency } = editor;

  return (
    <Sheet
      open={draft !== null}
      onClose={() => setDraft(null)}
      title={draft?.id ? "Edit service" : "New service"}
      description="Customers see this on your booking page."
      footer={
        draft ? (
          <div className="flex gap-2">
            {draft.id ? (
              <Button
                variant="ghost"
                className="text-danger-600 hover:bg-danger-50"
                loading={remove.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      "Remove this service? Past bookings keep their details.",
                    )
                  ) {
                    const service = list.find((entry) => entry.id === draft.id);
                    if (service) remove.mutate(service);
                  }
                }}
              >
                Remove
              </Button>
            ) : null}
            <div className="ml-auto flex gap-2">
              <Button variant="secondary" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button
                variant="accent"
                loading={save.isPending}
                onClick={() => (draft ? save.mutate(draft) : undefined)}
              >
                Save service
              </Button>
            </div>
          </div>
        ) : null
      }
    >
      {draft ? (
        <div className="space-y-4">
          <Field label="Service name" required>
            <Input
              placeholder="Skin fade"
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </Field>
          <Field label="Description" hint="Optional">
            <Textarea
              rows={2}
              placeholder="Sharp fade, clean finish, hot towel."
              value={draft.description}
              onChange={(event) =>
                setDraft({ ...draft, description: event.target.value })
              }
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Duration" hint="Minutes" required>
              <Input
                type="number"
                min={5}
                max={480}
                step={5}
                value={draft.durationMinutes}
                onChange={(event) =>
                  setDraft({ ...draft, durationMinutes: event.target.value })
                }
              />
            </Field>
            <Field label="Price" hint={currency} required>
              <Input
                type="number"
                min={0}
                step={50}
                placeholder="2500"
                value={draft.price}
                onChange={(event) => setDraft({ ...draft, price: event.target.value })}
              />
            </Field>
          </div>
          <Field label="Booking fee" hint={`Optional · ${currency}`}>
            <Input
              type="number"
              min={0}
              step={50}
              placeholder="Leave empty to use the shop fee"
              value={draft.fee}
              onChange={(event) => setDraft({ ...draft, fee: event.target.value })}
            />
          </Field>
          <div className="rounded-xl border border-ink-100 px-3.5">
            <Toggle
              checked={draft.isActive}
              onChange={(value) => setDraft({ ...draft, isActive: value })}
              label="Bookable online"
              description="Turn off to keep the service in your history without showing it to customers."
            />
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
