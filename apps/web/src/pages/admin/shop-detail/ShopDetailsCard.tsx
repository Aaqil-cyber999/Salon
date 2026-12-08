import type { ReactNode } from "react";
import type { AdminShopRecord, ShopRecord } from "../../../types";
import { Card } from "../../../components/ui";
import {
  MailIcon,
  MapPinIcon,
  PhoneIcon,
} from "../../../components/icons";
import { formatDateTime } from "../../../lib/format";

export function ShopDetailsCard({
  record,
  shop,
  address,
}: {
  record: AdminShopRecord;
  shop: ShopRecord;
  address: string;
}) {
  return (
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
        <Row
          label="Currency / timezone"
          value={`${shop.currency} · ${shop.timezone}`}
        />
        <Row label="Created" value={formatDateTime(shop.createdAt)} />
        {shop.suspendedAt ? (
          <Row label="Paused at" value={formatDateTime(shop.suspendedAt)} />
        ) : null}
      </dl>
    </Card>
  );
}

export function Row({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-ink-100 pb-2.5 last:border-0 last:pb-0">
      <dt className="shrink-0 text-xs font-medium uppercase tracking-wide text-ink-400">
        {label}
      </dt>
      <dd className="min-w-0 text-right text-sm text-ink-800">{value}</dd>
    </div>
  );
}
