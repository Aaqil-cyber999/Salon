import type { PublicShop } from "@barberbook/shared";
import { Button, Card } from "../../../components/ui";
import { CalendarIcon, ClockIcon } from "../../../components/icons";
import { formatDuration, formatMoney } from "../../../lib/format";

export function ServiceGrid({
  shop,
  selectedServiceId,
  onSelect,
  onBookNow,
}: {
  shop: PublicShop;
  selectedServiceId: string | null;
  onSelect: (serviceId: string) => void;
  onBookNow: () => void;
}) {
  return (
    <section className="mt-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-ink-950">Services</h2>
          <p className="mt-0.5 text-sm text-ink-500">
            Choose a service to see live availability.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onBookNow}>
          <CalendarIcon size={15} /> Book now
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {shop.services.map((entry) => (
          <Card
            key={entry.id}
            className={
              entry.id === selectedServiceId
                ? "border-brand-300 ring-1 ring-brand-200"
                : undefined
            }
          >
            <div className="flex items-start justify-between gap-4 p-4">
              <div className="min-w-0">
                <p className="font-semibold text-ink-950">{entry.name}</p>
                {entry.description ? (
                  <p className="mt-1 text-sm leading-relaxed text-ink-500">
                    {entry.description}
                  </p>
                ) : null}
                <p className="mt-2 flex items-center gap-2 text-xs text-ink-500">
                  <ClockIcon size={13} /> {formatDuration(entry.durationMinutes)}
                  <span className="text-ink-300">•</span>
                  <span className="font-semibold text-ink-800">
                    {formatMoney(entry.totalCents, shop.currency)}
                  </span>
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onSelect(entry.id)}
              >
                Select
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
