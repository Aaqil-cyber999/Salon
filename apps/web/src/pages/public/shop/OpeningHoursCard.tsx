import { Link } from "react-router-dom";
import type { PublicWorkingHour } from "@barberbook/shared";
import { Card, buttonClasses } from "../../../components/ui";
import {
  ChevronRightIcon,
  UsersIcon,
} from "../../../components/icons";
import { useI18n } from "../../../lib/i18n";
import { groupedOpeningHours, weekdayNames } from "./opening-hours";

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
        {workingHours.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">{t("Hours not listed")}</p>
        ) : (
          <ul className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {groupedOpeningHours(workingHours).map((group) => {
              const label =
                group.from === 1 && group.to === 7
                  ? t("Every day")
                  : group.from === group.to
                    ? t(weekdayNames[group.from - 1])
                    : `${t(weekdayNames[group.from - 1])} – ${t(
                        weekdayNames[group.to - 1],
                      )}`;
              return (
                <li
                  key={`${group.from}-${group.to}`}
                  className="flex items-center justify-between gap-3 text-ink-600"
                >
                  <span>{label}</span>
                  <span className="font-medium text-ink-900">
                    {t(group.hours)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {allowWalkIns ? (
          <Link
            to={`/walkin/${slug}`}
            className="group -mx-2 -mb-1 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border-t border-ink-100 px-2 pb-1 pt-4 transition duration-150 ease-out hover:bg-ink-50/70 active:scale-[0.99] active:bg-ink-100/60 motion-reduce:active:scale-100"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition group-active:scale-95">
                <UsersIcon size={17} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-950">
                  {t("Live queue")}
                </p>
                <p className="text-xs text-ink-500">
                  {t("Check how busy the shop is before you head over.")}
                </p>
              </div>
            </div>
            <span
              className={buttonClasses({
                variant: "secondary",
                size: "sm",
                className:
                  "w-full justify-center shrink-0 transition duration-150 ease-out group-hover:bg-ink-50 group-active:bg-ink-100 group-active:scale-[0.98] sm:w-auto",
              })}
            >
              {t("Join the queue")}
              <ChevronRightIcon
                size={14}
                className="-mr-0.5 ml-1 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
              />
            </span>
          </Link>
        ) : null}
      </Card>
    </section>
  );
}
