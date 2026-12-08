import {
  Button,
  Card,
  ErrorState,
  PageHeader,
} from "../../components/ui";
import { DayScheduleCard } from "./hours/DayScheduleCard";
import { ScopeChip } from "./hours/ScopeChip";
import { days } from "./hours/schedule";
import { useWorkingHoursEditor } from "./hours/useWorkingHoursEditor";

export default function HoursPage() {
  const editor = useWorkingHoursEditor();
  const { hours, schedule, staff } = editor;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Working hours"
        description="The hours the shop, or a barber, can take appointments."
        action={
          <Button
            variant="accent"
            size="sm"
            loading={editor.save.isPending}
            onClick={() => editor.save.mutate()}
          >
            Save hours
          </Button>
        }
      />

      {editor.isOwner && (staff.data?.staff.length ?? 0) > 1 ? (
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
          <ScopeChip
            active={editor.selected === null}
            onClick={() => editor.setSelected(null)}
          >
            Shop default
          </ScopeChip>
          {staff.data?.staff.map((barber) => (
            <ScopeChip
              key={barber.id}
              active={editor.selected === barber.id}
              onClick={() => editor.setSelected(barber.id)}
            >
              {barber.displayName}
            </ScopeChip>
          ))}
        </div>
      ) : null}

      <p className="text-xs leading-relaxed text-ink-500">
        {editor.selected === null
          ? "Shop default hours apply to everyone. Set a barber's own hours to override or narrow their availability."
          : "These hours replace the shop default for this barber. Availability is the overlap of shop and barber windows."}{" "}
        {editor.enabledCount} of 7 days open.
      </p>

      {hours.isLoading ? (
        <Card className="p-6 text-sm text-ink-500">Loading working hours…</Card>
      ) : hours.isError ? (
        <ErrorState
          message="Could not load working hours."
          onRetry={() => void hours.refetch()}
        />
      ) : (
        <div className="space-y-2.5">
          {days.map((day) => (
            <DayScheduleCard
              key={day.value}
              weekday={day.value}
              label={day.label}
              windows={schedule[day.value] ?? []}
              onToggle={editor.toggleDay}
              onAdd={editor.addWindow}
              onUpdate={editor.updateWindow}
              onRemove={editor.removeWindow}
            />
          ))}
        </div>
      )}

      <div className="flex justify-end">
        <Button
          variant="accent"
          loading={editor.save.isPending}
          onClick={() => editor.save.mutate()}
        >
          Save working hours
        </Button>
      </div>
    </div>
  );
}
