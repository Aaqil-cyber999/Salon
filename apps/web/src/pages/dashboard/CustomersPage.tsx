import { useDeferredValue, useState } from "react";
import type { BookingView } from "@barberbook/shared";
import { useActiveShopId } from "../../lib/shop";
import {
  useCustomer,
  useCustomers,
  useShopHome,
} from "../../lib/dashboard";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatTime,
  whatsappLink,
} from "../../lib/format";
import {
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Sheet,
  SkeletonList,
  StatusBadge,
} from "../../components/ui";
import {
  PhoneIcon,
  SearchIcon,
  UserIcon,
  UsersIcon,
  WhatsAppIcon,
} from "../../components/icons";

export default function CustomersPage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const customers = useCustomers(shopId, deferredSearch);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const isOwner = home.data?.membership.role === "owner";
  const timeZone = home.data?.shop.timezone ?? "Asia/Colombo";
  const currency = home.data?.shop.currency ?? "LKR";
  const list = customers.data?.customers ?? [];

  if (!isOwner) {
    return (
      <div className="space-y-4">
        <PageHeader title="Customers" />
        <Card className="p-5 text-sm text-ink-500">
          Customer records are available to the shop owner.
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customers"
        description="Everyone who has booked with you, newest activity first."
      />

      <div className="relative">
        <SearchIcon
          size={17}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
        />
        <Input
          className="pl-10"
          placeholder="Search by name or phone"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search customers"
        />
      </div>

      {customers.isLoading ? (
        <SkeletonList rows={5} />
      ) : customers.isError ? (
        <ErrorState
          message="Could not load customers."
          onRetry={() => void customers.refetch()}
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<UsersIcon size={22} />}
          title={deferredSearch.trim() ? "No matching customers" : "No customers yet"}
          description={
            deferredSearch.trim()
              ? "Try a different name or phone number."
              : "Customers appear here after their first booking."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-ink-100 bg-paper">
          {list.map((customer, index) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => setSelectedId(customer.id)}
              className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-ink-50/60 ${
                index > 0 ? "border-t border-ink-100" : ""
              }`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full accent-soft accent-text">
                <UserIcon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink-950">
                  {customer.fullName?.trim() || customer.phoneE164}
                </span>
                <span className="block truncate text-xs text-ink-500">
                  {customer.fullName ? customer.phoneE164 : "No name on record"}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-xs font-medium tabular-nums text-ink-700">
                  {customer.bookingCount}{" "}
                  {customer.bookingCount === 1 ? "visit" : "visits"}
                </span>
                <span className="block text-[11px] text-ink-400">
                  {customer.lastBookingAt
                    ? formatDate(customer.lastBookingAt, {}, timeZone)
                    : "—"}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      <CustomerSheet
        shopId={shopId}
        customerId={selectedId}
        timeZone={timeZone}
        currency={currency}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}

function CustomerSheet({
  shopId,
  customerId,
  timeZone,
  currency,
  onClose,
}: {
  shopId: string;
  customerId: string | null;
  timeZone: string;
  currency: string;
  onClose: () => void;
}) {
  const detail = useCustomer(shopId, customerId);
  const customer = detail.data?.customer;
  const bookings = detail.data?.bookings ?? [];
  const displayName = customer?.fullName?.trim() || customer?.phoneE164 || "Customer";

  return (
    <Sheet
      open={Boolean(customerId)}
      onClose={onClose}
      title={detail.isLoading ? "Loading customer…" : displayName}
      description={
        customer
          ? `${customer.bookingCount} ${
              customer.bookingCount === 1 ? "booking" : "bookings"
            } on record`
          : undefined
      }
    >
      {detail.isLoading ? (
        <SkeletonList rows={4} />
      ) : detail.isError || !customer ? (
        <ErrorState
          message="Could not load this customer."
          onRetry={() => void detail.refetch()}
        />
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border border-ink-100 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
              Contact
            </p>
            <p className="mt-1 font-medium text-ink-900">{displayName}</p>
            <p className="text-sm text-ink-500">{customer.phoneE164}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={`tel:${customer.phoneE164}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink-100 px-3 text-xs font-medium text-ink-800"
              >
                <PhoneIcon size={14} /> Call
              </a>
              <a
                href={whatsappLink(
                  customer.phoneE164,
                  `Hi ${displayName.split(" ")[0]}, it's ${customer.phoneE164 ? "your barber" : "your barber"}.`,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-50 px-3 text-xs font-medium text-brand-700"
              >
                <WhatsAppIcon size={14} /> WhatsApp
              </a>
            </div>
            <p className="mt-3 text-[11px] text-ink-400">
              First seen {formatDate(customer.createdAt, {}, timeZone)}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-ink-900">Booking history</h3>
            {bookings.length === 0 ? (
              <p className="mt-2 rounded-xl bg-ink-50 px-4 py-6 text-center text-sm text-ink-500">
                No bookings on record.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {bookings.map((booking) => (
                  <HistoryRow
                    key={booking.id}
                    booking={booking}
                    timeZone={timeZone}
                    currency={currency}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function HistoryRow({
  booking,
  timeZone,
  currency,
}: {
  booking: BookingView;
  timeZone: string;
  currency: string;
}) {
  return (
    <div className="rounded-xl border border-ink-100 px-3.5 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink-900">
            {booking.serviceName}
          </p>
          <p className="text-xs text-ink-500">
            {formatDateTime(booking.startsAt, timeZone)}
            {booking.staffName ? ` · ${booking.staffName}` : ""}
          </p>
        </div>
        <StatusBadge status={booking.status} />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-400">
        <span>{booking.reference}</span>
        <span>{formatMoney(booking.totalCents, currency)}</span>
      </div>
    </div>
  );
}
