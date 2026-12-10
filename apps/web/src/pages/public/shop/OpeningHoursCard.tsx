import type { PublicWorkingHour } from "@barberbook/shared";
import { Card } from "../../../components/ui";
import { useI18n } from "../../../lib/i18n";
import { openingHoursLabel, weekdayNames } from "./opening-hours";

export function OpeningHoursCard({
  workingHours,
}: {
  workingHours: PublicWorkingHour[];
}) {
  const { t } = useI18n();

  return (
    <section className="mt-5">
      <Card className="p-5">
        <h2 className="font-semibold text-ink-950">{t("Opening hours")}</h2>
        <ul className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {weekdayNames.map((weekday, index) => (
            <li
              key={weekday}
              className="flex items-center justify-between gap-3 text-ink-600"
            >
              <span>{t(weekday)}</span>
              <span className="font-medium text-ink-900">
                {t(openingHoursLabel(workingHours, index + 1))}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
