import type { AdminShopRecord, ShopRecord } from "../../../types";
import { StatCard } from "../../../components/ui";
import {
  CalendarIcon,
  ScissorsIcon,
  ShieldIcon,
  UsersIcon,
  WalkIcon,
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
  const appointments = record.appointmentCount ?? 0;
  const appointmentsDone = record.appointmentCompleted ?? 0;
  const walkIns = record.walkInCount ?? 0;
  const walkInsDone = record.walkInCompleted ?? 0;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <StatCard
        label="Appointments"
        value={String(appointments)}
        hint={`${appointmentsDone} completed`}
        icon={<CalendarIcon size={15} />}
      />
      <StatCard
        label="Walk-ins"
        value={String(walkIns)}
        hint={`${walkInsDone} completed`}
        icon={<WalkIcon size={15} />}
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
