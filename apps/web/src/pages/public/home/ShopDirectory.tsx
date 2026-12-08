import { useDeferredValue } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { ShopMark } from "../../../components/brand";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { ChevronRightIcon, MapPinIcon } from "../../../components/icons";
import { api } from "../../../lib/api";
import type { ShopDirectoryResponse } from "../../../types";

export function ShopDirectory({ search }: { search: string }) {
  const deferredSearch = useDeferredValue(search);
  const query = deferredSearch.trim();

  const directory = useQuery({
    queryKey: ["public-shop-directory", query],
    queryFn: () => {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      const suffix = params.toString();
      return api.get<ShopDirectoryResponse>(
        `/public/shops${suffix ? `?${suffix}` : ""}`,
      );
    },
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const count = directory.data?.shops.length;

  return (
    <section id="shops" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:py-16">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">
            Barbershops
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-ink-950 sm:text-3xl">
            {query ? `Shops matching “${query}”` : "Book with a local shop"}
          </h2>
        </div>
        {typeof count === "number" && count > 0 ? (
          <p className="text-sm text-ink-500">
            {count} {count === 1 ? "shop" : "shops"} taking bookings
          </p>
        ) : null}
      </div>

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
  if (state.isLoading) {
    return (
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} className="space-y-3 p-5">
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
          message="We could not load shops right now."
          onRetry={() => void state.refetch()}
        />
      </div>
    );
  }

  if (!state.data?.shops.length) {
    return (
      <p className="mt-6 rounded-2xl border border-dashed border-ink-200 p-6 text-center text-sm text-ink-500">
        {hasSearch
          ? "No shops matched your search. Try another name or city."
          : "No shops are listed yet. Check back soon."}
      </p>
    );
  }

  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {state.data.shops.map((shop) => (
        <Link key={shop.id} to={`/shop/${shop.slug}`} className="group">
          <Card className="flex h-full flex-col gap-4 p-5 transition group-hover:-translate-y-0.5 group-hover:border-brand-200 group-hover:shadow-lift">
            <div className="flex items-start gap-3">
              <ShopMark name={shop.name} logoUrl={shop.logoUrl} size={52} />
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-ink-950">{shop.name}</h3>
                <p className="mt-1 flex items-start gap-1 text-xs text-ink-500">
                  <MapPinIcon size={13} className="mt-0.5 shrink-0" />
                  <span className="line-clamp-2">
                    {[shop.addressLine, shop.city].filter(Boolean).join(", ") ||
                      "Location not listed"}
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
              <span className="text-xs text-ink-400">Pay at the shop</span>
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                Book now
                <ChevronRightIcon
                  size={15}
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
