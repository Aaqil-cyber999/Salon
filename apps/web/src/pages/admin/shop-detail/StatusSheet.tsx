import type { ShopRecord } from "../../../types";
import {
  Button,
  ErrorState,
  Field,
  Sheet,
  Textarea,
} from "../../../components/ui";
import type { AdminShopStatus } from "./useAdminShopStatus";

export function StatusSheet({
  shop,
  suspended,
  controller,
}: {
  shop: ShopRecord;
  suspended: boolean;
  controller: AdminShopStatus;
}) {
  const {
    statusOpen,
    setStatusOpen,
    reason,
    setReason,
    error,
    setStatus,
  } = controller;

  return (
    <Sheet
      open={statusOpen}
      onClose={() => setStatusOpen(false)}
      title={suspended ? "Reactivate this shop?" : "Pause this shop?"}
      description={
        suspended
          ? "The public booking page will accept bookings again."
          : "The public page stops accepting bookings until you reactivate it. Existing bookings are kept."
      }
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setStatusOpen(false)}>
            Cancel
          </Button>
          <Button
            variant={suspended ? "accent" : "danger"}
            loading={setStatus.isPending}
            onClick={() => setStatus.mutate(suspended ? "active" : "suspended")}
          >
            {suspended ? "Reactivate shop" : "Pause shop"}
          </Button>
        </div>
      }
    >
      {!suspended ? (
        <Field label="Reason" hint="Optional, stored internally">
          <Textarea
            rows={3}
            placeholder="e.g. unpaid subscription, owner request"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      ) : (
        <p className="text-sm text-ink-600">
          {shop.name} will be visible to customers again immediately.
        </p>
      )}
      {error ? (
        <div className="mt-3">
          <ErrorState message={error} />
        </div>
      ) : null}
    </Sheet>
  );
}
