import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { ShopMark } from "../../../components/brand";
import {
  Card,
  ErrorState,
  Input,
  Skeleton,
} from "../../../components/ui";
import { MapPinIcon } from "../../../components/icons";
import { api } from "../../../lib/api";
import type { ShopDirectoryResponse } from "../../../types";

export function ShopDirectory() {
  const [search, setSearch] = useState("");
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

  return (
    <section className="border-y border-ink-100 bg-paper/60">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">
              Find a barbershop
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-ink-950 sm:text-3xl">
              Book with a local shop.
            </h2>
          </div>
          <div className="w-full sm:max-w-sm">
            <label htmlFor="shop-search" className="sr-only">
              Search shops by name or city
            </label>
            <Input
              id="shop-search"
              placeholder="Search by shop name or city"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              autoComplete="off"
            />
          </div>
        </div>

        <DirectoryBody
          state={directory}
          hasSearch={Boolean(query)}
        />
      </div>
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
          <Card key={index} className="flex gap-4 p-4">
            <Skeleton className="h-14 w-14 rounded-2xl" />
            <div className="flex-1 space-y-2 py-1">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-5/6" />
            </div>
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
          <Card className="flex h-full gap-4 p-4 transition group-hover:-translate-y-0.5 group-hover:shadow-lift">
            <ShopMark name={shop.name} logoUrl={shop.logoUrl} size={56} />
            <div className="min-w-0">
              <h3 className="font-semibold text-ink-950">{shop.name}</h3>
              <p className="mt-1 flex items-center gap-1 text-xs text-ink-500">
                <MapPinIcon size={13} />
                {[shop.addressLine, shop.city].filter(Boolean).join(", ") ||
                  "Location not listed"}
              </p>
              {shop.description ? (
                <p className="mt-2 line-clamp-2 text-sm text-ink-500">
                  {shop.description}
                </p>
              ) : null}
              <span className="mt-3 inline-flex text-sm font-semibold text-brand-700">
                View shop
              </span>
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );
}
