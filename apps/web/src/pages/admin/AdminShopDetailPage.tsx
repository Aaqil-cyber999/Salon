import { Link, useNavigate, useParams } from "react-router-dom";
import { useAdminShop } from "../../lib/dashboard";
import { formatDate } from "../../lib/format";
import {
  Badge,
  Button,
  ErrorState,
  PageHeader,
  Skeleton,
} from "../../components/ui";
import {
  BanIcon,
  CheckIcon,
  ChevronLeftIcon,
  GlobeIcon,
} from "../../components/icons";
import { BookingRulesCard } from "./shop-detail/BookingRulesCard";
import { ShopDetailsCard } from "./shop-detail/ShopDetailsCard";
import { ShopPhotoCard } from "./shop-detail/ShopPhotoCard";
import { ShopStats } from "./shop-detail/ShopStats";
import { StatusSheet } from "./shop-detail/StatusSheet";
import { useAdminShopStatus } from "./shop-detail/useAdminShopStatus";

export default function AdminShopDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const detail = useAdminShop(id);
  const navigate = useNavigate();
  const controller = useAdminShopStatus(id);

  const record = detail.data;
  const shop = record?.shop;

  if (detail.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  if (detail.isError || !record || !shop) {
    return (
      <div className="space-y-4">
        <PageHeader title="Shop" />
        <ErrorState
          message="Could not load this shop."
          onRetry={() => void detail.refetch()}
        />
        <Button variant="secondary" onClick={() => navigate("/admin/shops")}>
          Back to shops
        </Button>
      </div>
    );
  }

  const pending = shop.status === "pending";
  const suspended = shop.status === "suspended";
  const address = [shop.addressLine, shop.city].filter(Boolean).join(", ");

  return (
    <div className="space-y-5">
      <PageHeader
        title={shop.name}
        description={`/shop/${shop.slug} · created ${formatDate(shop.createdAt)}`}
        back={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back to shops"
            onClick={() => navigate("/admin/shops")}
          >
            <ChevronLeftIcon size={19} />
          </Button>
        }
        action={
          <div className="flex items-center gap-2">
            {!pending ? (
              <Link
                to={`/shop/${shop.slug}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-ink-200 bg-paper px-3 text-sm font-medium text-ink-800 transition hover:bg-ink-50"
              >
                <GlobeIcon size={16} /> Public page
              </Link>
            ) : null}
            {pending ? (
              <Button
                variant="accent"
                loading={controller.setStatus.isPending}
                onClick={() => controller.setStatus.mutate("active")}
              >
                <CheckIcon size={16} /> Approve shop
              </Button>
            ) : (
              <Button
                variant={suspended ? "accent" : "danger"}
                onClick={controller.open}
              >
                {suspended ? <CheckIcon size={16} /> : <BanIcon size={16} />}
                {suspended ? "Reactivate" : "Pause shop"}
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge
          tone={pending ? "warning" : suspended ? "danger" : "success"}
        >
          {pending ? "Awaiting approval" : suspended ? "Paused" : "Active"}
        </Badge>
        {record.ownerEmail ? (
          <Badge tone="neutral">{record.ownerEmail}</Badge>
        ) : (
          <Badge tone="warning">No owner attached</Badge>
        )}
        {suspended && shop.suspendedReason ? (
          <span className="text-xs text-danger-600">{shop.suspendedReason}</span>
        ) : null}
      </div>

      <ShopStats record={record} shop={shop} />

      <div className="grid gap-4 lg:grid-cols-2">
        <ShopPhotoCard shop={shop} />
        <ShopDetailsCard record={record} shop={shop} address={address} />
      </div>

      <BookingRulesCard shopId={shop.id} settings={record.settings} />

      <p className="text-center text-[11px] text-ink-400">
        Shop data is protected by Row Level Security, and every admin action is
        checked against your platform-admin account.
      </p>

      {pending ? null : (
        <StatusSheet shop={shop} suspended={suspended} controller={controller} />
      )}
    </div>
  );
}
