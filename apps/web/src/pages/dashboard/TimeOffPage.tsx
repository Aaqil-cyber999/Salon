import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useActiveShopId } from "../../lib/shop";
import {
  useClosures,
  useShopHome,
  useStaff,
  useTimeBlocks,
  shopKeys,
} from "../../lib/dashboard";
import { api, ApiError } from "../../lib/api";
import { formatLongDate, formatTime, localDateOf } from "../../lib/format";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Select,
  Sheet,
  Textarea,
  useToast,
} from "../../components/ui";
import { CalendarIcon, ClockIcon, PlusIcon, TrashIcon } from "../../components/icons";

export default function TimeOffPage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const staff = useStaff(shopId);
  const isOwner = home.data?.membership.role === "owner";
  const timeZone = home.data?.shop.timezone ?? "Asia/Colombo";
  const closures = useClosures(shopId, isOwner);
  const timeBlocks = useTimeBlocks(shopId);
  const toast = useToast();
  const queryClient = useQueryClient();

  const [closureOpen, setClosureOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);

  const [closureScope, setClosureScope] = useState("");
  const [closureStart, setClosureStart] = useState(localDateOf(new Date(), timeZone));
  const [closureEnd, setClosureEnd] = useState(localDateOf(new Date(), timeZone));
  const [closureReason, setClosureReason] = useState("");

  const ownStaffId = home.data?.membership.staffId ?? "";
  const [blockStaff, setBlockStaff] = useState("");
  const [blockDate, setBlockDate] = useState(localDateOf(new Date(), timeZone));
  const [blockStart, setBlockStart] = useState("12:00");
  const [blockEnd, setBlockEnd] = useState("13:00");
  const [blockReason, setBlockReason] = useState("");

  useEffect(() => {
    if (!isOwner && ownStaffId) setBlockStaff(ownStaffId);
  }, [isOwner, ownStaffId]);

  const staffName = (id: string | null) =>
    id ? staff.data?.staff.find((barber) => barber.id === id)?.displayName ?? "Barber" : "Whole shop";

  const addClosure = useMutation({
    mutationFn: () =>
      api.post(
        `/shops/${shopId}/closures`,
        {
          staffId: closureScope || null,
          startsOn: closureStart,
          endsOn: closureEnd,
          reason: closureReason.trim() || null,
        },
        { auth: true },
      ),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Closure added." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.closures(shopId) });
      void queryClient.invalidateQueries({ queryKey: shopKeys.today(shopId) });
      setClosureOpen(false);
      setClosureReason("");
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not add the closure",
        description: error instanceof ApiError ? error.message : "Try again.",
      }),
  });

  const deleteClosure = useMutation({
    mutationFn: (id: string) =>
      api.delete(`/shops/${shopId}/closures/${id}`, { auth: true }),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Closure removed." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.closures(shopId) });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not remove the closure",
        description: error instanceof ApiError ? error.message : "Try again.",
      }),
  });

  const addBlock = useMutation({
    mutationFn: () => {
      if (!blockStaff) throw new Error("Choose a barber.");
      const startsAt = new Date(`${blockDate}T${blockStart}:00+05:30`);
      const endsAt = new Date(`${blockDate}T${blockEnd}:00+05:30`);
      if (endsAt <= startsAt) throw new Error("The end time must be after the start.");
      return api.post(
        `/shops/${shopId}/time-blocks`,
        {
          staffId: blockStaff,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
          reason: blockReason.trim() || null,
        },
        { auth: true },
      );
    },
    onSuccess: () => {
      toast.push({ tone: "success", title: "Time blocked." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.timeBlocks(shopId) });
      setBlockOpen(false);
      setBlockReason("");
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not block that time",
        description:
          error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Try again.",
      }),
  });

  const deleteBlock = useMutation({
    mutationFn: (id: string) =>
      api.delete(`/shops/${shopId}/time-blocks/${id}`, { auth: true }),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Time block removed." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.timeBlocks(shopId) });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not remove the block",
        description: error instanceof ApiError ? error.message : "Try again.",
      }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Holidays & time off"
        description="Close the shop for a holiday, or block a chair for an hour."
      />

      {isOwner ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-ink-950">Shop holidays</h2>
              <p className="text-sm text-ink-500">
                Whole days when nobody can book.
              </p>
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
                    loading={deleteClosure.isPending && deleteClosure.variables === closure.id}
                    onClick={() => deleteClosure.mutate(closure.id)}
                  >
                    <TrashIcon size={15} />
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </section>
      ) : null}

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
                  loading={deleteBlock.isPending && deleteBlock.variables === block.id}
                  onClick={() => deleteBlock.mutate(block.id)}
                >
                  <TrashIcon size={15} />
                </Button>
              </Card>
            ))}
          </div>
        )}
      </section>

      {isOwner ? (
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
                    if (closureEnd < event.target.value) setClosureEnd(event.target.value);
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
      ) : null}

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
    </div>
  );
}
