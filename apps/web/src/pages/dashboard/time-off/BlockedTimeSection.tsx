import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Select,
  Sheet,
} from "../../../components/ui";
import { ClockIcon, PlusIcon, TrashIcon } from "../../../components/icons";
import { formatLongDate, formatTime } from "../../../lib/format";
import type { TimeOff } from "./useTimeOff";

export function BlockedTimeSection({ timeOff }: { timeOff: TimeOff }) {
  const {
    isOwner,
    timeZone,
    staff,
    timeBlocks,
    staffName,
    addBlock,
    deleteBlock,
    blockOpen,
    setBlockOpen,
    blockStaff,
    setBlockStaff,
    blockDate,
    setBlockDate,
    blockStart,
    setBlockStart,
    blockEnd,
    setBlockEnd,
    blockReason,
    setBlockReason,
  } = timeOff;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-ink-950">Blocked time</h2>
          <p className="text-sm text-ink-500">
            Lunch breaks, errands and one-off appointments.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setBlockOpen(true)}>
          <PlusIcon size={15} /> Block time
        </Button>
      </div>

      {timeBlocks.isLoading ? (
        <Card className="p-5 text-sm text-ink-500">Loading blocked time…</Card>
      ) : timeBlocks.isError ? (
        <ErrorState
          message="Could not load blocked time."
          onRetry={() => void timeBlocks.refetch()}
        />
      ) : (timeBlocks.data?.timeBlocks.length ?? 0) === 0 ? (
        <EmptyState
          icon={<ClockIcon size={22} />}
          title="No blocked time"
          description="Use this to keep a barber out of the book for a specific window without closing the shop."
        />
      ) : (
        <div className="space-y-2">
          {timeBlocks.data?.timeBlocks.map((block) => (
            <Card key={block.id} className="flex items-center gap-3 p-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink-100 text-ink-600">
                <ClockIcon size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink-950">
                  {formatLongDate(block.startsAt, timeZone)} ·{" "}
                  {formatTime(block.startsAt, timeZone)} –{" "}
                  {formatTime(block.endsAt, timeZone)}
                </p>
                <p className="text-xs text-ink-500">
                  {staffName(block.staffId)}
                  {block.reason ? ` · ${block.reason}` : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete time block"
                loading={
                  deleteBlock.isPending && deleteBlock.variables === block.id
                }
                onClick={() => deleteBlock.mutate(block.id)}
              >
                <TrashIcon size={15} />
              </Button>
            </Card>
          ))}
        </div>
      )}

      <Sheet
        open={blockOpen}
        onClose={() => setBlockOpen(false)}
        title="Block time"
        description="This chair will not appear as available during the window."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setBlockOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="accent"
              loading={addBlock.isPending}
              onClick={() => addBlock.mutate()}
            >
              Block time
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Barber" required>
            <Select
              value={blockStaff}
              onChange={(event) => setBlockStaff(event.target.value)}
              disabled={!isOwner}
            >
              <option value="">Choose a barber</option>
              {(staff.data?.staff ?? []).map((barber) => (
                <option key={barber.id} value={barber.id}>
                  {barber.displayName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date" required>
            <Input
              type="date"
              value={blockDate}
              onChange={(event) => setBlockDate(event.target.value)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start" required>
              <Input
                type="time"
                value={blockStart}
                onChange={(event) => setBlockStart(event.target.value)}
              />
            </Field>
            <Field label="End" required>
              <Input
                type="time"
                value={blockEnd}
                onChange={(event) => setBlockEnd(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Reason" hint="Optional">
            <Input
              placeholder="Lunch"
              value={blockReason}
              onChange={(event) => setBlockReason(event.target.value)}
            />
          </Field>
        </div>
      </Sheet>
    </section>
  );
}
