import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
} from "../../../components/ui";
import { ClockIcon, EditIcon, PlusIcon, ScissorsIcon } from "../../../components/icons";
import { formatMoney } from "../../../lib/format";
import type { ServicesEditor } from "./useServicesEditor";

export function ServiceList({ editor }: { editor: ServicesEditor }) {
  const {
    services,
    isOwner,
    currency,
    list,
    openNew,
    openEdit,
  } = editor;

  if (services.isLoading) {
    return (
      <div className="space-y-2.5" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, index) => (
          <Card key={index} className="space-y-2.5 p-4">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-1/3" />
          </Card>
        ))}
      </div>
    );
  }

  if (services.isError) {
    return (
      <ErrorState
        message="Could not load services."
        onRetry={() => void services.refetch()}
      />
    );
  }

  if (list.length === 0) {
    return (
      <EmptyState
        icon={<ScissorsIcon size={22} />}
        title="No services yet"
        description="Add your first service — a haircut, beard trim or full package — so customers can book."
        action={
          isOwner ? (
            <Button variant="accent" size="sm" onClick={openNew}>
              <PlusIcon size={15} /> Add service
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-2.5">
      {list.map((service) => (
        <Card key={service.id} className="p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-ink-950">{service.name}</p>
                {service.isActive ? (
                  <Badge tone="success">Bookable</Badge>
                ) : (
                  <Badge tone="neutral">Hidden</Badge>
                )}
              </div>
              {service.description ? (
                <p className="mt-1 text-sm leading-relaxed text-ink-500">
                  {service.description}
                </p>
              ) : null}
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                <span className="inline-flex items-center gap-1">
                  <ClockIcon size={13} /> {service.durationMinutes} min
                </span>
                <span className="font-semibold text-ink-800">
                  {formatMoney(service.priceCents, currency)}
                </span>
                {service.appointmentFeeCents !== null ? (
                  <span>
                    + {formatMoney(service.appointmentFeeCents, currency)} fee
                  </span>
                ) : null}
              </p>
            </div>
            {isOwner ? (
              <div className="flex shrink-0 gap-1.5">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${service.name}`}
                  onClick={() => openEdit(service)}
                >
                  <EditIcon size={17} />
                </Button>
              </div>
            ) : null}
          </div>
        </Card>
      ))}
    </div>
  );
}
