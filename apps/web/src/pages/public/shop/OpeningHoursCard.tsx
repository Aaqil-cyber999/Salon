import { Link } from "react-router-dom";
import type { PublicWorkingHour } from "@barberbook/shared";
import { Card, buttonClasses } from "../../../components/ui";
import {
  ChevronRightIcon,
  UsersIcon,
} from "../../../components/icons";
import { useI18n } from "../../../lib/i18n";
import { openingHoursLabel, weekdayNames } from "./opening-hours";

export function OpeningHoursCard({
  workingHours,
  slug,
  allowWalkIns,
}: {
  workingHours: PublicWorkingHour[];
  slug: string;
  allowWalkIns: boolean;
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

        {allowWalkIns ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <UsersIcon size={17} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-950">
                  {t("Live queue")}
                </p>
                <p className="text-xs text-ink-500">
                  {t("See the wait before you head over.")}
                </p>
              </div>
            </div>
            <Link
              to={`/walkin/${slug}`}
              className={buttonClasses({
                variant: "secondary",
                size: "sm",
                className: "w-full justify-center shrink-0 sm:w-auto",
              })}
            >
              {t("Join the queue")}
              <ChevronRightIcon size={14} className="-mr-0.5 ml-1" />
            </Link>
          </div>
        ) : null}
      </Card>
    </section>
  );
}
