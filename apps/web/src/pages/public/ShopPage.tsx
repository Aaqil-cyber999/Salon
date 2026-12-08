import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "../../lib/api";
import { publicApi } from "../../lib/public-api";
import type { PublicShopResponse } from "../../types";
import { ErrorState, Skeleton } from "../../components/ui";
import { ShopView } from "./shop/ShopView";

export default function ShopPage() {
  const { slug = "" } = useParams();

  const shopQuery = useQuery({
    queryKey: ["public-shop", slug],
    queryFn: () => publicApi.getShop(slug),
    enabled: Boolean(slug),
  });

  if (shopQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-10">
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-10 w-2/3" />
        <ShopSkeletonList />
      </div>
    );
  }

  if (shopQuery.isError || !shopQuery.data?.shop) {
    const message =
      shopQuery.error instanceof ApiError
        ? shopQuery.error.message
        : "We could not load this shop.";
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <ErrorState message={message} onRetry={() => void shopQuery.refetch()} />
        <p className="mt-6 text-center text-sm text-ink-500">
          <Link
            to="/"
            className="font-semibold text-ink-900 underline underline-offset-4"
          >
            Go to the BarberBook home page
          </Link>
        </p>
      </div>
    );
  }

  return <ShopView slug={slug} shop={shopQuery.data.shop} />;
}

function ShopSkeletonList() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <Skeleton key={index} className="h-20 w-full rounded-2xl" />
      ))}
    </div>
  );
}
