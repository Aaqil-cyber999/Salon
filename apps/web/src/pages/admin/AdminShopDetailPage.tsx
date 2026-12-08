import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAdminShop } from "../../lib/dashboard";
import { api, ApiError } from "../../lib/api";
import { formatDate, formatDateTime, formatMoney } from "../../lib/format";
import type { ShopRecord } from "../../types";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  PageHeader,
  Sheet,
  Skeleton,
  StatCard,
  Textarea,
  useToast,
} from "../../components/ui";
import {
  BanIcon,
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  GlobeIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  ScissorsIcon,
  ShieldIcon,
  UsersIcon,
} from "../../components/icons";

export default function AdminShopDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const detail = useAdminShop(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [statusOpen, setStatusOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const record = detail.data;
  const shop = record?.shop;

  const setStatus = useMutation({
    mutationFn: (status: "active" | "suspended") =>
      api.patch<{ shop: ShopRecord }>(
        `/admin/shops/${id}/status`,
        { status, reason: reason.trim() || undefined },
        { auth: true },
      ),
    onSuccess: (_result, status) => {
      toast.push({
        tone: "success",
        title: status === "suspended" ? "Shop paused." : "Shop reactivated.",
        description:
          status === "suspended"
            ? "The public booking page now shows a closed notice."
            : "Customers can book again.",
      });
      setStatusOpen(false);
      setReason("");
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      void queryClient.invalidateQueries({ queryKey: ["shop", id] });
    },
    onError: (caught) => {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not update the shop status.",
      );
    },
  });

  if (detail.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  if (detail.isError || !record || !shop) {
    return (
      <div className="space-y-4">
        <PageHeader title="Shop" />
        <ErrorState
          message="Could not load this shop."
          onRetry={() => void detail.refetch()}
        />
        <Button variant="secondary" onClick={() => navigate("/admin/shops")}>
          Back to shops
        </Button>
      </div>
    );
  }

  const suspended = shop.status === "suspended";
  const address = [shop.addressLine, shop.city].filter(Boolean).join(", ");
  const settings = record.settings;

  return (
    <div className="space-y-5">
      <PageHeader
        title={shop.name}
        description={`/shop/${shop.slug} · created ${formatDate(shop.createdAt)}`}
        back={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back to shops"
            onClick={() => navigate("/admin/shops")}
          >
            <ChevronLeftIcon size={19} />
          </Button>
        }
        action={
          <div className="flex items-center gap-2">
            <Link
              to={`/shop/${shop.slug}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-ink-200 bg-paper px-3 text-sm font-medium text-ink-800 transition hover:bg-ink-50"
            >
              <GlobeIcon size={16} /> Public page
            </Link>
            <Button
              variant={suspended ? "accent" : "danger"}
              onClick={() => {
                setReason("");
                setError(null);
                setStatusOpen(true);
              }}
            >
              {suspended ? <CheckIcon size={16} /> : <BanIcon size={16} />}
              {suspended ? "Reactivate" : "Pause shop"}
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={suspended ? "danger" : "success"}>
          {suspended ? "Paused" : "Active"}
        </Badge>
        {record.ownerEmail ? (
          <Badge tone="neutral">{record.ownerEmail}</Badge>
        ) : (
          <Badge tone="warning">No owner attached</Badge>
        )}
        {suspended && shop.suspendedReason ? (
          <span className="text-xs text-danger-600">{shop.suspendedReason}</span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Total bookings"
          value={String(record.bookingCount)}
          icon={<CalendarIcon size={15} />}
        />
        <StatCard
          label="Upcoming"
          value={String(record.upcomingCount ?? 0)}
          hint="Pending and confirmed"
          icon={<ScissorsIcon size={15} />}
        />
        <StatCard
          label="Barbers"
          value={String(record.staffCount ?? 0)}
          icon={<UsersIcon size={15} />}
        />
        <StatCard
          label="Appointment fee"
          value={formatMoney(settings.appointmentFeeCents, shop.currency)}
          hint={settings.feePolicy.replace("_", " ")}
          icon={<ShieldIcon size={15} />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-ink-900">Shop details</h2>
          <dl className="mt-3 space-y-2.5 text-sm">
            <Row label="Owner" value={record.ownerName ?? "Not set"} />
            <Row
              label="Owner email"
              value={
                record.ownerEmail ? (
                  <a
                    href={`mailto:${record.ownerEmail}`}
                    className="inline-flex items-center gap-1.5 text-brand-700 hover:underline"
                  >
                    <MailIcon size={14} /> {record.ownerEmail}
                  </a>
                ) : (
                  "—"
                )
              }
            />
            <Row
              label="Phone"
              value={
                shop.phone ? (
                  <a
                    href={`tel:${shop.phone}`}
                    className="inline-flex items-center gap-1.5 text-brand-700 hover:underline"
                  >
                    <PhoneIcon size={14} /> {shop.phone}
                  </a>
                ) : (
                  "—"
                )
              }
            />
            <Row
              label="Address"
              value={
                address ? (
                  <span className="inline-flex items-start gap-1.5">
                    <MapPinIcon size={14} className="mt-0.5 shrink-0" /> {address}
                  </span>
                ) : (
                  "—"
                )
              }
            />
            <Row label="Currency / timezone" value={`${shop.currency} · ${shop.timezone}`} />
            <Row label="Created" value={formatDateTime(shop.createdAt)} />
            {shop.suspendedAt ? (
              <Row label="Paused at" value={formatDateTime(shop.suspendedAt)} />
            ) : null}
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-ink-900">Booking rules</h2>
          <dl className="mt-3 space-y-2.5 text-sm">
            <Row
              label="Approval"
              value={
                settings.bookingMode === "auto"
                  ? "Instant confirmation"
                  : "Owner approves each request"
              }
            />
            <Row label="Slot interval" value={`${settings.slotIntervalMinutes} minutes`} />
            <Row
              label="Notice required"
              value={
                settings.minNoticeMinutes === 0
                  ? "None"
                  : `${settings.minNoticeMinutes} minutes`
              }
            />
            <Row label="Book ahead" value={`${settings.maxAdvanceDays} days`} />
            <Row label="Buffer" value={`${settings.bufferMinutes} minutes`} />
            <Row
              label="Customer cancel"
              value={
                settings.allowCustomerCancel
                  ? `Allowed until ${settings.cancelCutoffMinutes} minutes before`
                  : "Not allowed"
              }
            />
            <Row
              label="Customer reschedule"
              value={
                settings.allowCustomerReschedule
                  ? `Allowed until ${settings.rescheduleCutoffMinutes} minutes before`
                  : "Not allowed"
              }
            />
            <Row
              label="Fee policy"
              value={
                settings.feePolicyText ||
                settings.feePolicy.replace(/_/g, " ")
              }
            />
          </dl>
        </Card>
      </div>

      <p className="text-center text-[11px] text-ink-400">
        Shop data is protected by Row Level Security. Platform admins use the
        service role only through this server API.
      </p>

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
              onClick={() =>
                setStatus.mutate(suspended ? "active" : "suspended")
              }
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
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-ink-100 pb-2.5 last:border-0 last:pb-0">
      <dt className="shrink-0 text-xs font-medium uppercase tracking-wide text-ink-400">
        {label}
      </dt>
      <dd className="min-w-0 text-right text-sm text-ink-800">{value}</dd>
    </div>
  );
}
