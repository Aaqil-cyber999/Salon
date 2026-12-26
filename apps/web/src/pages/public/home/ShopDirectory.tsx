import { useDeferredValue } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { ShopMark } from "../../../components/brand";
import { FavoriteButton } from "../../../components/favorite-button";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import {
  ChevronRightIcon,
  HeartIcon,
  MapPinIcon,
  XIcon,
} from "../../../components/icons";
import { useFavoriteShops } from "../../../lib/favorites";
import { useI18n } from "../../../lib/i18n";
import { publicApi } from "../../../lib/public-api";
import { useDragScroll } from "../../../lib/use-drag-scroll";
import type { ShopDirectoryResponse } from "../../../types";

/* One card layout shared by every breakpoint: a snap-sized card in the phone
 * strip, a normal grid cell from `sm` up. */
const cardItemShell =
  "group w-[82%] max-w-xs shrink-0 sm:w-auto sm:max-w-none sm:shrink";

/* `scroll-px-4` keeps snapped cards on the same 16px gutter as the heading;
 * without it the browser snaps the first card flush to the screen edge. */
const stripShell =
  "-mx-4 mt-6 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 bb-drag sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3";

export function ShopDirectory({ search }: { search: string }) {
  const { t } = useI18n();
  const deferredSearch = useDeferredValue(search);
  const query = deferredSearch.trim();
  const favourites = useFavoriteShops();

  const directory = useQuery({
    queryKey: ["public-shop-directory", query],
    queryFn: () => publicApi.listShops(query),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const count = directory.data?.shops.length;
  const showFavourites = !query && favourites.shops.length > 0;

  return (
    <section id="shops" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:py-16">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">
            {t("Barbershops")}
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-ink-950 sm:text-3xl">
            {query
              ? t("Shops matching “{query}”", { query })
              : t("Book with a local shop")}
          </h2>
          {!query && typeof count === "number" && count > 1 ? (
            <p className="mt-1 text-xs text-ink-400 sm:hidden">
              {t("Swipe to browse · tap a shop to book")}
            </p>
          ) : null}
        </div>
        {typeof count === "number" && count > 0 ? (
          <p className="text-sm text-ink-500">
            {t(
              count === 1
                ? "{count} shop taking bookings"
                : "{count} shops taking bookings",
              { count },
            )}
          </p>
        ) : null}
      </div>

      {showFavourites ? (
        <div className="mt-5 rounded-2xl border border-ink-100 bg-cream/60 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">
              <HeartIcon size={13} className="text-danger-500" fill="currentColor" />
              {t("Your favourites")}
            </span>
            {favourites.shops.map((shop) => (
              <span
                key={shop.slug}
                className="inline-flex items-center gap-1 rounded-full border border-ink-200 bg-paper py-1 pl-3 pr-1 text-xs font-medium text-ink-700"
              >
                <Link to={`/shop/${shop.slug}`} className="hover:text-brand-700">
                  {shop.name}
                </Link>
                <button
                  type="button"
                  aria-label={t("Remove {name} from favourites", {
                    name: shop.name,
                  })}
                  onClick={() =>
                    favourites.toggle({
                      id: shop.id,
                      slug: shop.slug,
                      name: shop.name,
                    })
                  }
                  className="flex h-5 w-5 items-center justify-center rounded-full text-ink-400 transition hover:bg-ink-100 hover:text-ink-700"
                >
                  <XIcon size={11} />
                </button>
              </span>
            ))}
            <span className="text-[11px] text-ink-400">
              {t("Saved on this device")}
            </span>
          </div>
        </div>
      ) : null}

      <DirectoryBody state={directory} hasSearch={Boolean(query)} />
    </section>
  );
}

function DirectoryBody({
  state,
  hasSearch,
}: {
  state: UseQueryResult<ShopDirectoryResponse>;
  hasSearch: boolean;
}) {
  const { t } = useI18n();

  if (state.isLoading) {
    return (
      <div className={stripShell} aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <Card
            key={index}
            className="w-[82%] max-w-xs shrink-0 space-y-3 p-5 sm:w-auto sm:max-w-none"
          >
            <div className="flex gap-3">
              <Skeleton className="h-14 w-14 rounded-2xl" />
              <div className="flex-1 space-y-2 py-1">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <Skeleton className="h-3 w-5/6" />
            <Skeleton className="h-3 w-2/3" />
          </Card>
        ))}
      </div>
    );
  }

  if (state.isError) {
    return (
      <div className="mt-6">
        <ErrorState
          message={t("We could not load shops right now.")}
          onRetry={() => void state.refetch()}
        />
      </div>
    );
  }

  if (!state.data?.shops.length) {
    return (
      <p className="mt-6 rounded-2xl border border-dashed border-ink-200 p-6 text-center text-sm text-ink-500">
        {hasSearch
          ? t("No shops matched your search. Try another name or city.")
          : t("No shops are listed yet. Check back soon.")}
      </p>
    );
  }

  return <ShopStrip shops={state.data.shops} />;
}

/* Mounting the strip only once shops exist lets the drag hook attach to the
 * real scroller element; it cannot bind while the skeleton is rendered. */
function ShopStrip({ shops }: { shops: ShopDirectoryResponse["shops"] }) {
  const { t } = useI18n();
  const dragRef = useDragScroll<HTMLDivElement>();

  return (
    <div ref={dragRef} className={stripShell}>
      {shops.map((shop) => (
        <Link
          key={shop.id}
          to={`/shop/${shop.slug}`}
          state={{ showChooser: true }}
          className={cardItemShell}
          draggable={false}
        >
          <Card className="relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl border-ink-200/80 p-5 transition duration-150 group-hover:border-brand-300 group-hover:shadow-lift sm:group-hover:-translate-y-0.5 sm:group-active:scale-[0.99]">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-500 to-gold-400 opacity-80" />
            <FavoriteButton
              shop={{ id: shop.id, slug: shop.slug, name: shop.name }}
              className="absolute right-3 top-3.5"
            />
            <div className="flex items-start gap-3.5 pt-1">
              <ShopMark name={shop.name} logoUrl={shop.logoUrl} size={52} />
              <div className="min-w-0 flex-1 pr-9">
                <h3 className="text-base font-semibold text-ink-950">{shop.name}</h3>
                <p className="mt-1 flex items-start gap-1 text-xs text-ink-500">
                  <MapPinIcon size={13} className="mt-0.5 shrink-0 text-ink-400" />
                  <span className="line-clamp-2">
                    {[shop.addressLine, shop.city].filter(Boolean).join(", ") ||
                      t("Location not listed")}
                  </span>
                </p>
              </div>
            </div>

            {shop.description ? (
              <p className="line-clamp-2 text-sm leading-relaxed text-ink-500">
                {shop.description}
              </p>
            ) : null}

            <div className="mt-auto flex items-center justify-between border-t border-ink-100 pt-3">
              <span className="text-xs font-medium text-ink-400">
                {t("Pay at the shop")}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 transition group-hover:bg-brand-500 group-hover:text-white dark:bg-brand-500/15 dark:text-brand-300">
                {t("Book now")}
                <ChevronRightIcon
                  size={14}
                  className="transition group-hover:translate-x-0.5"
                />
              </span>
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );
}
