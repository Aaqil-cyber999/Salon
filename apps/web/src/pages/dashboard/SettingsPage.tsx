import { Button, Card, ErrorState, PageHeader } from "../../components/ui";
import { ArrivalCard } from "./settings/ArrivalCard";
import { CustomerChangesCard } from "./settings/CustomerChangesCard";
import { FeeCard } from "./settings/FeeCard";
import { LimitsCard } from "./settings/LimitsCard";
import { useBookingSettings } from "./settings/useBookingSettings";

export default function SettingsPage() {
  const { home, isOwner, draft, update, save } = useBookingSettings();

  if (!isOwner) {
    return (
      <div className="space-y-4">
        <PageHeader title="Booking settings" />
        <Card className="p-5 text-sm text-ink-500">
          Only the shop owner can change booking settings.
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Booking settings"
        description="Control how requests become bookings, and what customers can change."
        action={
          <Button
            variant="accent"
            size="sm"
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            Save settings
          </Button>
        }
      />

      {home.isError ? (
        <ErrorState
          message="Could not load settings."
          onRetry={() => void home.refetch()}
        />
      ) : null}

      <ArrivalCard draft={draft} update={update} />
      <FeeCard draft={draft} update={update} />
      <CustomerChangesCard draft={draft} update={update} />
      <LimitsCard draft={draft} update={update} />

      <div className="flex justify-end">
        <Button
          variant="accent"
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          Save settings
        </Button>
      </div>
    </div>
  );
}
