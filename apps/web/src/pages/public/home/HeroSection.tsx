import { useDeferredValue, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ShopMark } from "../../../components/brand";
import { Button } from "../../../components/ui";
import {
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  HeartIcon,
  MapPinIcon,
  ScissorsIcon,
  SearchIcon,
  SparkleIcon,
} from "../../../components/icons";
import { useFavoriteShops } from "../../../lib/favorites";
import { useI18n } from "../../../lib/i18n";
import { publicApi } from "../../../lib/public-api";

const slots = ["8:00", "8:45", "9:30", "10:15", "11:00", "11:45"];

const guarantees = ["Live availability", "Pay at the shop", "No app needed"];

export function HeroSection({
  search,
  onSearch,
}: {
  search: string;
  onSearch: (value: string) => void;
}) {
  const { t } = useI18n();
  const { shops: favourites } = useFavoriteShops();
  const [open, setOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const deferredSearch = useDeferredValue(search);
  const query = deferredSearch.trim();

  const suggestions = useQuery({
    queryKey: ["public-shop-directory", query],
    queryFn: () => publicApi.listShops(query),
    enabled: query.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const favouriteNames = favourites.slice(0, 2).map((shop) => shop.name);
  const placeholder = favouriteNames.length
    ? t("Your favourites: {names}", {
        names: `${favouriteNames.join(" · ")}${
          favourites.length > 2 ? ` +${favourites.length - 2}` : ""
        }`,
      })
    : t("Search a shop or city");

  const showDropdown = open && search.trim().length > 0;
  const matches = (suggestions.data?.shops ?? []).slice(0, 6);

  function showShops(event: FormEvent) {
    event.preventDefault();
    setOpen(false);
    document
      .getElementById("shops")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section className="theme-light relative bg-ink-950 text-paper">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 top-0 h-80 w-80 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-gold-400/20 blur-3xl" />
        <div
          aria-hidden
          className="absolute -bottom-28 -right-10 hidden rotate-12 text-white/[0.04] sm:block"
        >
          <ScissorsIcon size={460} />
        </div>
      </div>

      <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-14 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-20">
        <div className="min-w-0">
          <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-paper/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-paper/80 ring-1 ring-inset ring-paper/15">
            <SparkleIcon size={14} className="shrink-0 text-gold-400" />
            <span className="min-w-0 break-words">
              {t("Book a barbershop near you")}
            </span>
          </span>

          <h1 className="mt-5 break-words text-4xl font-semibold leading-[1.04] sm:text-5xl lg:text-[3.75rem]">
            {t("Find your barber.")}
            <br />
            <span className="text-gold-400">{t("Grab your slot.")}</span>
          </h1>

          <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-paper/65 sm:text-base">
            {t(
              "See real availability from local shops, pick your service and time, then pay at the shop. Booking takes less than a minute.",
            )}
          </p>

          <div ref={searchBoxRef} className="relative mt-7 max-w-xl">
            <form
              onSubmit={showShops}
              className="flex items-center gap-1.5 rounded-2xl bg-paper p-1.5 shadow-lift"
            >
              <div className="relative flex-1">
                <SearchIcon
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
                />
                <input
                  type="text"
                  value={search}
                  onFocus={() => setOpen(true)}
                  onChange={(event) => {
                    onSearch(event.target.value);
                    setOpen(true);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setOpen(false);
                  }}
                  placeholder={placeholder}
                  autoComplete="off"
                  aria-label={t("Search shops by name or city")}
                  className="h-11 w-full rounded-xl bg-transparent pl-10 pr-3 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none"
                />
              </div>
              <Button type="submit" variant="accent" className="shrink-0 px-5">
                {t("Find shops")}
              </Button>
            </form>

            {showDropdown ? (
              <div
                role="listbox"
                aria-label={t("Matching shops")}
                className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-ink-200 bg-paper text-ink-900 shadow-lift"
              >
                {suggestions.isLoading && matches.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-ink-500">
                    {t("Searching...")}
                  </p>
                ) : matches.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-ink-500">
                    {t("No shops matched your search.")}
                  </p>
                ) : (
                  <ul className="divide-y divide-ink-100">
                    {matches.map((shop) => {
                      const place = [shop.addressLine, shop.city]
                        .filter(Boolean)
                        .join(", ");
                      return (
                        <li key={shop.id}>
                          <Link
                            to={`/shop/${shop.slug}`}
                            state={{ showChooser: true }}
                            onClick={() => setOpen(false)}
                            className="flex items-center gap-3 px-3.5 py-2.5 transition hover:bg-ink-50"
                          >
                            <ShopMark
                              name={shop.name}
                              logoUrl={shop.logoUrl}
                              size={36}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-ink-950">
                                {shop.name}
                              </span>
                              {place ? (
                                <span className="block truncate text-xs text-ink-500">
                                  {place}
                                </span>
                              ) : null}
                            </span>
                            <ChevronRightIcon
                              size={16}
                              className="shrink-0 text-ink-400"
                            />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : null}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-paper/60">
            {guarantees.map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                <CheckIcon size={13} className="text-brand-300" />
                {t(item)}
              </span>
            ))}
          </div>

          {favourites.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-paper/60">
                <HeartIcon
                  size={13}
                  className="text-danger-500"
                  fill="currentColor"
                />
                {t("Your favourites")}
              </span>
              {favourites.slice(0, 3).map((shop) => (
                <Link
                  key={shop.slug}
                  to={`/shop/${shop.slug}`}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] py-1 pl-3 pr-2 font-medium text-paper/85 transition hover:bg-white/[0.12] hover:text-paper"
                >
                  {shop.name}
                  <ChevronRightIcon size={12} className="text-paper/50" />
                </Link>
              ))}
              {favourites.length > 3 ? (
                <span className="text-paper/50">
                  {t("+{count} more", { count: favourites.length - 3 })}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <HeroPreview />
      </div>
    </section>
  );
}

function HeroPreview() {
  const { t } = useI18n();

  return (
    <div className="relative mx-auto hidden w-full max-w-md lg:block lg:max-w-none">
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-400 text-ink-950">
              <ScissorsIcon size={20} />
            </span>
            <div>
              <p className="text-sm font-semibold">Ceylon Fade Studio</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-paper/50">
                <MapPinIcon size={12} /> Colombo 05
              </p>
            </div>
          </div>
          <span className="rounded-full bg-brand-400/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-brand-100 ring-1 ring-inset ring-brand-300/30">
            {t("Open today")}
          </span>
        </div>

        <div className="mt-5 rounded-2xl bg-paper p-4 text-ink-950 shadow-card">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
              {t("Today · available")}
            </p>
            <span className="text-[11px] font-medium text-brand-700">
              {t("{count} slots", { count: slots.length })}
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {slots.map((time, index) => (
              <span
                key={time}
                className={
                  index === 1
                    ? "rounded-lg bg-brand-600 py-2 text-center text-xs font-semibold text-white"
                    : "rounded-lg bg-ink-50 py-2 text-center text-xs font-semibold text-ink-700"
                }
              >
                {time}
              </span>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-ink-100 pt-3">
            <div>
              <p className="text-sm font-semibold">Skin fade</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-500">
                <ClockIcon size={12} /> 30 min · LKR 2,500
              </p>
            </div>
            <Link
              to="/shop/ceylon-fade"
              className="inline-flex h-9 items-center rounded-lg bg-ink-950 px-3.5 text-xs font-semibold text-paper transition hover:bg-ink-800"
            >
              {t("Book")}
            </Link>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-paper/50">
          <span className="inline-flex items-center gap-1.5">
            <CheckIcon size={13} /> {t("Instant confirmation")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarIcon size={13} /> {t("Free to book")}
          </span>
        </div>
      </div>

      <Link
        to="/shop/ceylon-fade"
        className="mx-auto mt-4 flex w-fit items-center gap-2 rounded-full border border-white/15 bg-ink-900/70 px-4 py-2 text-xs font-medium text-paper transition hover:bg-ink-900"
      >
        <SparkleIcon size={13} className="text-gold-400" />
        {t("Try the demo shop")}
      </Link>
    </div>
  );
}
