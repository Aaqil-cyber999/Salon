import type { AdminShopRecord, ShopRecord } from "../../../types";
import { StatCard } from "../../../components/ui";
import {
  CalendarIcon,
  ScissorsIcon,
  ShieldIcon,
  UsersIcon,
} from "../../../components/icons";
import { formatMoney } from "../../../lib/format";

export function ShopStats({
  record,
  shop,
}: {
  record: AdminShopRecord;
  shop: ShopRecord;
}) {
  const settings = record.settings;

  return (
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
  );
}
