import { Button, Card, Input } from "../../../components/ui";
import { PlusIcon, TrashIcon } from "../../../components/icons";
import { cn } from "../../../lib/cn";
import type { Window } from "./schedule";

export function DayScheduleCard({
  weekday,
  label,
  windows,
  onToggle,
  onAdd,
  onUpdate,
  onRemove,
}: {
  weekday: number;
  label: string;
  windows: Window[];
  onToggle: (weekday: number) => void;
  onAdd: (weekday: number) => void;
  onUpdate: (weekday: number, index: number, patch: Partial<Window>) => void;
  onRemove: (weekday: number, index: number) => void;
}) {
  const open = windows.length > 0;

  return (
    <Card className={cn("p-4", !open && "bg-ink-50/40")}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={open}
            onClick={() => onToggle(weekday)}
            className={cn(
              "relative h-6 w-11 shrink-0 rounded-full transition",
              open ? "accent-bg" : "bg-ink-200",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition",
                open ? "left-[22px]" : "left-0.5",
              )}
            />
          </button>
          <div>
            <p className="text-sm font-semibold text-ink-950">{label}</p>
            <p className="text-xs text-ink-400">
              {open
                ? `${windows.length} window${windows.length > 1 ? "s" : ""}`
                : "Closed"}
            </p>
          </div>
        </div>
        {open ? (
          <Button variant="ghost" size="sm" onClick={() => onAdd(weekday)}>
            <PlusIcon size={14} /> Split shift
          </Button>
        ) : null}
      </div>

      {open ? (
        <div className="mt-3 space-y-2 border-t border-ink-100 pt-3">
          {windows.map((window, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                type="time"
                value={window.start}
                onChange={(event) =>
                  onUpdate(weekday, index, { start: event.target.value })
                }
                className="h-10 max-w-[130px]"
                aria-label={`${label} start`}
              />
              <span className="text-xs text-ink-400">to</span>
              <Input
                type="time"
                value={window.end}
                onChange={(event) =>
                  onUpdate(weekday, index, { end: event.target.value })
                }
                className="h-10 max-w-[130px]"
                aria-label={`${label} end`}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove window"
                onClick={() => onRemove(weekday, index)}
              >
                <TrashIcon size={15} />
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

