import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
} from "../../../components/ui";
import { EditIcon, PlusIcon, UsersIcon } from "../../../components/icons";
import type { StaffEditor } from "./useStaffEditor";

export function StaffList({ editor }: { editor: StaffEditor }) {
  const { staff, isOwner, list, serviceList, openNew, openEdit } = editor;

  if (staff.isLoading) {
    return (
      <div className="space-y-2.5" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, index) => (
          <Card key={index} className="flex items-center gap-3 p-4">
            <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </Card>
        ))}
      </div>
    );
  }

  if (staff.isError) {
    return (
      <ErrorState
        message="Could not load barbers."
        onRetry={() => void staff.refetch()}
      />
    );
  }

  if (list.length === 0) {
    return (
      <EmptyState
        icon={<UsersIcon size={22} />}
        title="No barbers yet"
        description="Add each person who works in the shop. You can assign services and manage their hours."
        action={
          isOwner ? (
            <Button variant="accent" size="sm" onClick={openNew}>
              <PlusIcon size={15} /> Add barber
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-2.5">
      {list.map((barber) => {
        const barberServices = serviceList.filter((service) =>
          barber.serviceIds.includes(service.id),
        );
        return (
          <Card key={barber.id} className="flex items-start gap-3 p-4">
            {barber.photoUrl ? (
              <img
                src={barber.photoUrl}
                alt={barber.displayName}
                className="h-11 w-11 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full accent-soft text-sm font-bold accent-text">
                {barber.displayName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase())
                  .join("")}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-ink-950">{barber.displayName}</p>
                {barber.isActive ? (
                  <Badge tone="success">Active</Badge>
                ) : (
                  <Badge tone="neutral">Inactive</Badge>
                )}
                {barber.memberId ? <Badge tone="info">Has login</Badge> : null}
              </div>
              <p className="mt-1 text-xs text-ink-500">
                {barberServices.length > 0
                  ? barberServices.map((service) => service.name).join(" · ")
                  : "All services (no restriction set)"}
              </p>
            </div>
            {isOwner ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Edit ${barber.displayName}`}
                onClick={() => openEdit(barber)}
              >
                <EditIcon size={17} />
              </Button>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
