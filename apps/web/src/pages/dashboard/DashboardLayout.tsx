import { Link, Navigate, NavLink, Outlet } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "../../lib/auth";
import { useActiveShop } from "../../lib/shop";
import { useShopHome } from "../../lib/dashboard";
import { accentVars } from "../../lib/theme";
import { cn } from "../../lib/cn";
import { Logo, ShopMark } from "../../components/brand";
import { Badge, Select, Skeleton } from "../../components/ui";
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
} from "../../components/icons";

const primaryNav = [
  { to: "/dashboard/today", label: "Today", icon: HomeIcon },
  { to: "/dashboard/upcoming", label: "Upcoming", icon: ListIcon },
  { to: "/dashboard/add", label: "Add", icon: PlusIcon },
  { to: "/dashboard/services", label: "Services", icon: ScissorsIcon },
  { to: "/dashboard/more", label: "More", icon: MoreIcon },
];

const sideNav = [
  ...primaryNav.slice(0, 2),
  ...primaryNav.slice(3),
];

export default function DashboardLayout() {
  const { active, memberships, isLoading, setShopId } = useActiveShop();
  const { user } = useAuth();
  const home = useShopHome(active?.shopId ?? "");
  const shop = home.data?.shop;
  const role = home.data?.membership.role ?? active?.role;
  const style = accentVars(shop?.accentColor);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-10">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (!active) return <Navigate to="/onboarding" replace />;

  return (
    <div style={style} className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-ink-100 bg-paper/80 px-4 py-5 backdrop-blur lg:flex">
        <Logo />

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
                {role === "owner" ? "Owner" : "Barber"}
              </p>
            </div>
          </div>
          {memberships.length > 1 ? (
            <div className="mt-2.5">
              <Select
                aria-label="Switch shop"
                value={active.shopId}
                onChange={(event) => setShopId(event.target.value)}
                className="h-9 text-xs"
              >
                {memberships.map((membership) => (
                  <option key={membership.shopId} value={membership.shopId}>
                    {membership.shopName}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
        </div>

        <nav className="mt-5 space-y-1">
          {sideNav.map((item) => (
            <SideLink key={item.to} to={item.to} label={item.label}>
              <item.icon size={18} />
            </SideLink>
          ))}
        </nav>

        <div className="mt-5 border-t border-ink-100 pt-4">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400">
            Shop tools
          </p>
          <div className="mt-2 space-y-1">
            <SideLink to="/dashboard/customers" label="Customers">
              <UsersIcon size={18} />
            </SideLink>
            <SideLink to="/dashboard/stats" label="Stats">
              <ChartIcon size={18} />
            </SideLink>
            <SideLink to="/dashboard/share" label="Share & QR">
              <QrIcon size={18} />
            </SideLink>
            <SideLink to="/dashboard/settings" label="Settings">
              <SettingsIcon size={18} />
            </SideLink>
          </div>
        </div>

        <div className="mt-auto space-y-2 pt-5">
          <Link
            to={`/s/${active.shopSlug}`}
            className="flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-200 bg-paper text-sm font-medium text-ink-800 hover:bg-ink-50"
          >
            <CalendarIcon size={16} /> View public page
          </Link>
          {user?.email ? (
            <p className="truncate px-1 text-center text-[11px] text-ink-400">
              {user.email}
            </p>
          ) : null}
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-20 border-b border-ink-100 bg-paper/90 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Logo compact />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink-950">
                {shop?.name ?? active.shopName}
              </p>
              <p className="text-[10px] font-medium uppercase tracking-wide text-ink-400">
                {role === "owner" ? "Owner" : "Barber"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {memberships.length > 1 ? (
              <Select
                aria-label="Switch shop"
                value={active.shopId}
                onChange={(event) => setShopId(event.target.value)}
                className="h-9 max-w-[130px] text-xs"
              >
                {memberships.map((membership) => (
                  <option key={membership.shopId} value={membership.shopId}>
                    {membership.shopName}
                  </option>
                ))}
              </Select>
            ) : (
              <Badge tone={shop?.status === "suspended" ? "danger" : "success"}>
                {shop?.status === "suspended" ? "Paused" : "Active"}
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
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-paper/95 px-2 pt-1.5 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-around">
          {primaryNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex min-w-[58px] flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-medium transition",
                  isActive ? "text-brand-700" : "text-ink-400",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-xl transition",
                      item.to === "/dashboard/add"
                        ? "accent-bg -mt-4 shadow-lift ring-4 ring-cream"
                        : isActive
                          ? "bg-brand-50 text-brand-700"
                          : "text-ink-400",
                    )}
                  >
                    <item.icon size={item.to === "/dashboard/add" ? 22 : 19} />
                  </span>
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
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
          "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition",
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
