import { useEffect, useRef, type ReactNode } from "react";
import { Link, Navigate, NavLink, Outlet } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../lib/auth";
import { useActiveShop } from "../../lib/shop";
import { prefetchShopDashboard, shopKeys, useShopHome } from "../../lib/dashboard";
import { useQueueRealtime } from "../../lib/queue-realtime";
import { accentVars } from "../../lib/theme";
import { useI18n } from "../../lib/i18n";
import { cn } from "../../lib/cn";
import { Logo, ShopMark } from "../../components/brand";
import { LanguageSwitcher } from "../../components/language-switcher";
import { ThemeToggle } from "../../components/theme-toggle";
import {
  AddBookingChooserProvider,
  useAddChooser,
} from "../../components/add-booking-chooser";
import { PendingApproval } from "./PendingApproval";
import { Badge, Select, Skeleton } from "../../components/ui";
import { SessionUnavailableScreen } from "../../components/auth-states";
import {
  CalendarIcon,
  ChartIcon,
  HomeIcon,
  ListIcon,
  MoreIcon,
  PlusIcon,
  QrIcon,
  ScissorsIcon,
  SettingsIcon,
  UsersIcon,
  WalletIcon,
} from "../../components/icons";

const primaryNav = [
  { to: "/dashboard/today", label: "Today", icon: HomeIcon },
  { to: "/dashboard/bookings", label: "Upcoming", icon: ListIcon },
  { to: "/dashboard/add", label: "Add", icon: PlusIcon },
  { to: "/dashboard/services", label: "Services", icon: ScissorsIcon },
  { to: "/dashboard/more", label: "More", icon: MoreIcon },
];

const sideNav = [
  ...primaryNav.slice(0, 2),
  ...primaryNav.slice(3),
];

/* Owners get Stats in the bottom bar; barbers cannot open Stats, so their slot
 * stays Services. */
const ownerBottomNav = [
  ...primaryNav.slice(0, 3),
  { to: "/dashboard/stats", label: "Stats", icon: ChartIcon },
  primaryNav[4],
];

export default function DashboardLayout() {
  return (
    <AddBookingChooserProvider>
      <DashboardShell />
    </AddBookingChooserProvider>
  );
}

function DashboardShell() {
  const { t } = useI18n();
  const { active, memberships, isLoading, isError, refetch, setShopId } =
    useActiveShop();
  const { open: openAddChooser } = useAddChooser();
  const { user } = useAuth();
  const shopPending = active?.shopStatus === "pending";
  /* Pending shops cannot read shop data, so skip the request entirely. */
  const home = useShopHome(shopPending ? "" : (active?.shopId ?? ""));
  const shop = home.data?.shop;
  const role = home.data?.membership.role ?? active?.role;
  const style = accentVars(shop?.accentColor);
  const queryClient = useQueryClient();
  const prefetchedShop = useRef<string | null>(null);
  const homeData = home.data;
  const activeShopId = shopPending ? "" : (active?.shopId ?? "");

  useQueueRealtime(activeShopId, Boolean(activeShopId), () => {
    void queryClient.invalidateQueries({ queryKey: shopKeys.today(activeShopId) });
    void queryClient.invalidateQueries({
      queryKey: ["shop", activeShopId, "bookings"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["shop", activeShopId, "stats"],
    });
  });

  /* Once the shell knows the shop and role, warm every dashboard screen in
   * the background. Pages then render straight from cache, and React Query
   * only revalidates quietly when something has actually gone stale. */
  useEffect(() => {
    if (!active?.shopId || !homeData) return;
    const { shopId } = active;
    const { timezone: timeZone } = homeData.shop;
    const isOwner = homeData.membership.role === "owner";
    const staffId = homeData.membership.staffId;

    let cancelled = false;
    const run = () => {
      if (cancelled || prefetchedShop.current === shopId) return;
      prefetchedShop.current = shopId;
      void prefetchShopDashboard(queryClient, {
        shopId,
        timeZone,
        isOwner,
        staffId,
      });
    };

    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 1200 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(id);
      };
    }

    const timer = window.setTimeout(run, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [active, homeData, queryClient]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-10">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  /* A transient failure must not look like "no shop" and bounce an existing
   * owner into onboarding. Keep the session and offer a retry. */
  if (isError && !active) {
    return (
      <SessionUnavailableScreen
        title="We can't load your shop"
        description="You're still signed in. Check your connection and try again."
        onRetry={refetch}
      />
    );
  }

  if (!active) return <Navigate to="/onboarding" replace />;
  if (shopPending) return <PendingApproval />;

  return (
    <div style={style} className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-ink-100 bg-paper/80 px-4 py-5 backdrop-blur lg:flex">
        <div className="flex items-center justify-between">
          <Logo />
          <div className="flex items-center gap-1">
            <LanguageSwitcher compact />
            <ThemeToggle />
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-ink-100 bg-paper p-3">
          <div className="flex items-center gap-2.5">
            <ShopMark
              name={shop?.name ?? active.shopName}
              logoUrl={shop?.logoUrl}
              size={36}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink-950">
                {shop?.name ?? active.shopName}
              </p>
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-400">
                {t(role === "owner" ? "Owner" : "Barber")}
              </p>
            </div>
          </div>
          {memberships.length > 1 ? (
            <div className="mt-2.5">
              <Select
                aria-label={t("Switch shop")}
                value={active.shopId}
                onChange={(event) => setShopId(event.target.value)}
                className="h-9 text-xs"
              >
                {memberships.map((membership) => (
                  <option key={membership.shopId} value={membership.shopId}>
                    {membership.shopName}
                    {membership.shopStatus === "pending"
                      ? t(" (pending)")
                      : ""}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
        </div>

        <nav className="mt-5 space-y-1">
          {sideNav.map((item) => (
            <SideLink key={item.to} to={item.to} label={t(item.label)}>
              <item.icon size={18} />
            </SideLink>
          ))}
        </nav>

        <div className="mt-5 border-t border-ink-100 pt-4">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400">
            {t("Shop tools")}
          </p>
          <div className="mt-2 space-y-1">
            {role === "owner" ? (
              <>
                <SideLink to="/dashboard/customers" label={t("Customers")}>
                  <UsersIcon size={18} />
                </SideLink>
                <SideLink to="/dashboard/accounts" label={t("Accounts")}>
                  <WalletIcon size={18} />
                </SideLink>
                <SideLink to="/dashboard/stats" label={t("Stats")}>
                  <ChartIcon size={18} />
                </SideLink>
              </>
            ) : null}
            <SideLink to="/dashboard/share" label={t("Share & QR")}>
              <QrIcon size={18} />
            </SideLink>
            {role === "owner" ? (
              <SideLink to="/dashboard/settings" label={t("Settings")}>
                <SettingsIcon size={18} />
              </SideLink>
            ) : null}
          </div>
        </div>

        <div className="mt-auto space-y-2 pt-5">
          <Link
            to={`/shop/${active.shopSlug}`}
            className="flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-paper text-sm font-medium text-ink-800 hover:bg-ink-50"
          >
            <CalendarIcon size={16} /> {t("View public page")}
          </Link>
          {user?.email ? (
            <p className="truncate px-1 text-center text-[11px] text-ink-400">
              {user.email}
            </p>
          ) : null}
        </div>
      </aside>

      {/* Mobile header */}
      <header className="safe-top sticky top-0 z-20 border-b border-ink-100 bg-paper/90 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Logo compact />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink-950">
                {shop?.name ?? active.shopName}
              </p>
              <p className="text-[10px] font-medium uppercase tracking-wide text-ink-400">
                {t(role === "owner" ? "Owner" : "Barber")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <LanguageSwitcher compact />
            <ThemeToggle />
            {memberships.length > 1 ? (
              <Select
                aria-label={t("Switch shop")}
                value={active.shopId}
                onChange={(event) => setShopId(event.target.value)}
                className="h-9 max-w-[130px] text-xs"
              >
                {memberships.map((membership) => (
                  <option key={membership.shopId} value={membership.shopId}>
                    {membership.shopName}
                    {membership.shopStatus === "pending"
                      ? t(" (pending)")
                      : ""}
                  </option>
                ))}
              </Select>
            ) : (
              <Badge tone={shop?.status === "suspended" ? "danger" : "success"}>
                {t(shop?.status === "suspended" ? "Paused" : "Active")}
              </Badge>
            )}
          </div>
        </div>
      </header>

      <main className="px-4 pb-28 pt-4 sm:px-6 lg:ml-64 lg:px-8 lg:pb-12 lg:pt-8">
        <div className="mx-auto max-w-5xl">
          <Outlet />
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="safe-bar-x-tight safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-paper/95 pt-1.5 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-around">
          {(role === "owner" ? ownerBottomNav : primaryNav).map((item) =>
            item.to === "/dashboard/add" ? (
              <button
                key={item.to}
                type="button"
                onClick={openAddChooser}
                className="flex min-w-[58px] flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-medium text-ink-400"
              >
                <span className="accent-bg -mt-4 flex h-9 w-9 items-center justify-center rounded-xl shadow-lift ring-4 ring-cream">
                  <item.icon size={22} />
                </span>
                <span>{t(item.label)}</span>
              </button>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "flex min-w-[58px] flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-medium transition duration-150 active:scale-[0.94]",
                    isActive ? "text-brand-700" : "text-ink-400",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-xl transition",
                        isActive ? "bg-brand-50 text-brand-700" : "text-ink-400",
                      )}
                    >
                      <item.icon size={19} />
                    </span>
                    <span>{t(item.label)}</span>
                  </>
                )}
              </NavLink>
            ),
          )}
        </div>
      </nav>
    </div>
  );
}

function SideLink({
  to,
  label,
  children,
}: {
  to: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition duration-150 active:scale-[0.98]",
          isActive
            ? "bg-brand-50 text-brand-800"
            : "text-ink-600 hover:bg-ink-50 hover:text-ink-950",
        )
      }
    >
      {children}
      {label}
    </NavLink>
  );
}
