import { useDeferredValue, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ShopMark } from "../../../components/brand";
import { Button } from "../../../components/ui";
import {
  CheckIcon,
  ChevronRightIcon,
  SearchIcon,
  SparkleIcon,
  XIcon,
} from "../../../components/icons";
import { useFavoriteShops } from "../../../lib/favorites";
import { useI18n } from "../../../lib/i18n";
import { publicApi } from "../../../lib/public-api";

const highlights = ["Live availability", "Pay at the shop", "No app needed"];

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
    <section className="relative border-b border-ink-100/70 bg-gradient-to-b from-cream/70 via-paper to-paper">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-0 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-brand-500/10 blur-3xl" />
        <div className="absolute -right-24 top-10 h-64 w-64 rounded-full bg-gold-400/15 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-4xl px-4 pb-12 pt-12 text-center sm:pb-16 sm:pt-16">
        <span className="inline-flex items-center gap-2 rounded-full border border-ink-200 bg-paper px-3.5 py-1.5 text-xs font-semibold text-ink-700 shadow-sm">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <SparkleIcon size={13} className="text-brand-600" />
          <span>{t("Book a barbershop near you")}</span>
        </span>

        <h1 className="mt-6 text-4xl font-semibold tracking-tight text-ink-950 sm:text-5xl lg:text-6xl">
          {t("Find your barber.")}{" "}
          <span className="text-brand-600">{t("Grab your slot.")}</span>
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-ink-600 sm:text-lg">
          {t(
            "See real availability from local shops, pick your service and time, then pay at the shop. Booking takes less than a minute.",
          )}
        </p>

        <div ref={searchBoxRef} className="relative mx-auto mt-8 max-w-2xl text-left">
          <form
            onSubmit={showShops}
            className="flex items-center gap-2 rounded-2xl border border-ink-200 bg-paper p-2 shadow-lift transition focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-500/10"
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
                className="h-11 w-full rounded-xl bg-transparent pl-10 pr-8 text-sm text-ink-950 placeholder:text-ink-400 focus:outline-none sm:text-base"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => {
                    onSearch("");
                    setOpen(false);
                  }}
                  aria-label={t("Clear search")}
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-400 transition hover:bg-ink-100 hover:text-ink-700"
                >
                  <XIcon size={14} />
                </button>
              ) : null}
            </div>
            <Button type="submit" variant="accent" className="h-11 shrink-0 rounded-xl px-5">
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
                          className="flex items-center gap-3 px-4 py-3 transition hover:bg-ink-50"
                        >
                          <ShopMark
                            name={shop.name}
                            logoUrl={shop.logoUrl}
                            size={38}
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

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-ink-500 sm:text-sm">
          {highlights.map((item) => (
            <span key={item} className="inline-flex items-center gap-1.5">
              <CheckIcon size={14} className="text-emerald-600" />
              {t(item)}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
