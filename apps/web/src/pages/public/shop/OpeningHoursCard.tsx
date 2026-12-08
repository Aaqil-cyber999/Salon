import type { PublicWorkingHour } from "@barberbook/shared";
import { Card } from "../../../components/ui";
import { openingHoursLabel, weekdayNames } from "./opening-hours";

export function OpeningHoursCard({
  workingHours,
}: {
  workingHours: PublicWorkingHour[];
}) {
  return (
    <section className="mt-5">
      <Card className="p-5">
        <h2 className="font-semibold text-ink-950">Opening hours</h2>
        <ul className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {weekdayNames.map((weekday, index) => (
            <li
              key={weekday}
              className="flex items-center justify-between gap-3 text-ink-600"
            >
              <span>{weekday}</span>
              <span className="font-medium text-ink-900">
                {openingHoursLabel(workingHours, index + 1)}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
