import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Select,
  Sheet,
  Textarea,
} from "../../../components/ui";
import { CalendarIcon, PlusIcon, TrashIcon } from "../../../components/icons";
import { formatLongDate } from "../../../lib/format";
import type { TimeOff } from "./useTimeOff";

export function ClosuresSection({ timeOff }: { timeOff: TimeOff }) {
  const {
    isOwner,
    timeZone,
    staff,
    closures,
    staffName,
    addClosure,
    deleteClosure,
    closureOpen,
    setClosureOpen,
    closureScope,
    setClosureScope,
    closureStart,
    setClosureStart,
    closureEnd,
    setClosureEnd,
    closureReason,
    setClosureReason,
  } = timeOff;

  if (!isOwner) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-ink-950">Shop holidays</h2>
          <p className="text-sm text-ink-500">Whole days when nobody can book.</p>
        </div>
        <Button variant="accent" size="sm" onClick={() => setClosureOpen(true)}>
          <PlusIcon size={15} /> Add closure
        </Button>
      </div>

      {closures.isLoading ? (
        <Card className="p-5 text-sm text-ink-500">Loading closures…</Card>
      ) : closures.isError ? (
        <ErrorState
          message="Could not load closures."
          onRetry={() => void closures.refetch()}
        />
      ) : (closures.data?.closures.length ?? 0) === 0 ? (
        <EmptyState
          icon={<CalendarIcon size={22} />}
          title="No holidays added"
          description="Add a closure for Vesak, a family trip, or a day of deep cleaning."
        />
      ) : (
        <div className="space-y-2">
          {closures.data?.closures.map((closure) => (
            <Card key={closure.id} className="flex items-center gap-3 p-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <CalendarIcon size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink-950">
                  {closure.startsOn === closure.endsOn
                    ? formatLongDate(`${closure.startsOn}T12:00:00+05:30`, timeZone)
                    : `${formatLongDate(`${closure.startsOn}T12:00:00+05:30`, timeZone)} – ${formatLongDate(`${closure.endsOn}T12:00:00+05:30`, timeZone)}`}
                </p>
                <p className="text-xs text-ink-500">
                  {staffName(closure.staffId)}
                  {closure.reason ? ` · ${closure.reason}` : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete closure"
                loading={
                  deleteClosure.isPending && deleteClosure.variables === closure.id
                }
                onClick={() => deleteClosure.mutate(closure.id)}
              >
                <TrashIcon size={15} />
              </Button>
            </Card>
          ))}
        </div>
      )}

      <Sheet
        open={closureOpen}
        onClose={() => setClosureOpen(false)}
        title="Add a closure"
        description="No online bookings will be offered on these days."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setClosureOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="accent"
              loading={addClosure.isPending}
              onClick={() => addClosure.mutate()}
            >
              Add closure
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Applies to">
            <Select
              value={closureScope}
              onChange={(event) => setClosureScope(event.target.value)}
            >
              <option value="">Whole shop</option>
              {(staff.data?.staff ?? []).map((barber) => (
                <option key={barber.id} value={barber.id}>
                  {barber.displayName} only
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From" required>
              <Input
                type="date"
                value={closureStart}
                onChange={(event) => {
                  setClosureStart(event.target.value);
                  if (closureEnd < event.target.value) {
                    setClosureEnd(event.target.value);
                  }
                }}
              />
            </Field>
            <Field label="To" required>
              <Input
                type="date"
                min={closureStart}
                value={closureEnd}
                onChange={(event) => setClosureEnd(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Reason" hint="Optional">
            <Textarea
              rows={2}
              placeholder="Vesak holiday"
              value={closureReason}
              onChange={(event) => setClosureReason(event.target.value)}
            />
          </Field>
        </div>
      </Sheet>
    </section>
  );
}
