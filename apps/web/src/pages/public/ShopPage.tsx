import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "../../lib/api";
import { publicApi } from "../../lib/public-api";
import type { PublicShopResponse } from "../../types";
import { ErrorState, Skeleton } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { ShopView } from "./shop/ShopView";

export default function ShopPage() {
  const { t } = useI18n();
  const { slug = "" } = useParams();

  const shopQuery = useQuery({
    queryKey: ["public-shop", slug],
    queryFn: () => publicApi.getShop(slug),
    enabled: Boolean(slug),
  });

  if (shopQuery.isLoading) {
    return (
      <div className="min-h-screen" aria-hidden="true">
        <div className="safe-top border-b border-ink-100 bg-paper/80">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
        <div className="mx-auto max-w-5xl space-y-4 px-4 py-6">
          <Skeleton className="h-40 w-full rounded-3xl" />
          <Skeleton className="h-9 w-1/2" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (shopQuery.isError || !shopQuery.data?.shop) {
    const message =
      shopQuery.error instanceof ApiError
        ? shopQuery.error.message
        : t("We could not load this shop.");
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <ErrorState message={message} onRetry={() => void shopQuery.refetch()} />
        <p className="mt-6 text-center text-sm text-ink-500">
          <Link
            to="/"
            className="font-semibold text-ink-900 underline underline-offset-4"
          >
            {t("Go to the bookbarber.lk home page")}
          </Link>
        </p>
      </div>
    );
  }

  return <ShopView slug={slug} shop={shopQuery.data.shop} />;
}
