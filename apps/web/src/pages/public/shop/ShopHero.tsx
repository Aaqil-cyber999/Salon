import type { ReactNode } from "react";
import type { PublicShop } from "@barberbook/shared";
import { ShopMark } from "../../../components/brand";
import { Badge } from "../../../components/ui";
import {
  CalendarIcon,
  ClockIcon,
  MapPinIcon,
  PhoneIcon,
  ScissorsIcon,
  WhatsAppIcon,
} from "../../../components/icons";
import { mapsLink, whatsappLink } from "../../../lib/format";
import { useI18n } from "../../../lib/i18n";

export function ShopHero({
  shop,
  todayLabel,
  live,
}: {
  shop: PublicShop;
  todayLabel: string;
  live?: ReactNode;
}) {
  const { t } = useI18n();
  const address = [shop.addressLine, shop.city].filter(Boolean).join(", ");

  return (
    <section className="theme-light relative mt-5 overflow-hidden rounded-3xl bg-ink-950 p-6 text-paper shadow-lift sm:p-9">
      <div
        className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-30 blur-3xl"
        style={{ background: "var(--accent)" }}
      />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <ShopMark name={shop.name} logoUrl={shop.logoUrl} size={64} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold sm:text-3xl">{shop.name}</h1>
              {shop.status === "active" ? (
                <Badge tone="success">{t("Book online")}</Badge>
              ) : null}
            </div>
            {shop.description ? (
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-paper/70">
                {shop.description}
              </p>
            ) : null}
            {address ? (
              <a
                href={mapsLink(address)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-sm text-paper/75 transition hover:text-paper active:opacity-70"
              >
                <MapPinIcon size={15} />
                {address}
              </a>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {live}
          {shop.phone ? (
            <a
              href={`tel:${shop.phone.replace(/\s/g, "")}`}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-paper/10 px-3.5 text-sm font-medium text-paper transition hover:bg-paper/20 active:scale-[0.97] active:bg-paper/25 motion-reduce:active:scale-100"
            >
              <PhoneIcon size={16} /> {t("Call")}
            </a>
          ) : null}
          {shop.whatsappNumber ? (
            <a
              href={whatsappLink(
                shop.whatsappNumber,
                `Hi ${shop.name}, I would like to book an appointment.`,
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-paper/10 px-3.5 text-sm font-medium text-paper transition hover:bg-paper/20 active:scale-[0.97] active:bg-paper/25 motion-reduce:active:scale-100"
            >
              <WhatsAppIcon size={16} /> WhatsApp
            </a>
          ) : null}
        </div>
      </div>

      <div className="relative mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-paper/60">
        <span className="inline-flex items-center gap-1.5">
          <ClockIcon size={14} /> {t("Today · {hours}", { hours: todayLabel })}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CalendarIcon size={14} />{" "}
          {t("Book up to {days} days ahead", { days: shop.maxAdvanceDays })}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ScissorsIcon size={14} />{" "}
          {t("Pay at the shop · {currency}", { currency: shop.currency })}
        </span>
      </div>
    </section>
  );
}
