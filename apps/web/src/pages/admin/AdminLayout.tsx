import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useMe } from "../../lib/shop";
import { useAuth } from "../../lib/auth";
import { prefetchAdminDashboard } from "../../lib/dashboard";
import { usePlatformRealtime } from "../../lib/queue-realtime";
import { useI18n } from "../../lib/i18n";
import { cn } from "../../lib/cn";
import { Logo } from "../../components/brand";
import { LanguageSwitcher } from "../../components/language-switcher";
import { ThemeToggle } from "../../components/theme-toggle";
import { Badge, Skeleton } from "../../components/ui";
import {
  AuthLoadingScreen,
  SessionUnavailableScreen,
} from "../../components/auth-states";
import { AdminForbidden } from "./AdminForbidden";
import {
  BellIcon,
  CalendarIcon,
  ChartIcon,
  ChevronLeftIcon,
  GlobeIcon,
  HomeIcon,
  PlusIcon,
  ShieldIcon,
} from "../../components/icons";

const adminNav = [
  { to: "/admin", label: "Overview", icon: ChartIcon, end: true },
  { to: "/admin/shops", label: "Shops", icon: GlobeIcon, end: false },
  { to: "/admin/bookings", label: "Appointments", icon: CalendarIcon, end: false },
  { to: "/admin/notifications", label: "Notifications", icon: BellIcon, end: false },
  { to: "/admin/shops/new", label: "Create shop", icon: PlusIcon, end: true },
];

export default function AdminLayout() {
  const { t } = useI18n();
  const me = useMe();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const prefetched = useRef(false);
  const isAdmin = Boolean(me.data?.isPlatformAdmin);

  /* New walk-ins and bookings stream in live for every admin screen: stats,
   * shop list, appointments and shop detail all live under ["admin"]. */
  usePlatformRealtime(isAdmin, () => {
    void queryClient.invalidateQueries({ queryKey: ["admin"] });
  });

  /* Warm the admin overview and shop list as soon as access is confirmed so
   * tab switches render from cache instead of showing skeletons. */
  useEffect(() => {
    if (!isAdmin || prefetched.current) return;
    prefetched.current = true;

    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(
        () => prefetchAdminDashboard(queryClient),
        { timeout: 1200 },
      );
      return () => window.cancelIdleCallback(id);
    }

    const timer = window.setTimeout(
      () => prefetchAdminDashboard(queryClient),
      200,
    );
    return () => window.clearTimeout(timer);
  }, [isAdmin, queryClient]);

  if (me.isLoading) {
    return <AuthLoadingScreen />;
  }

  if (me.isError && !me.data) {
    return (
      <SessionUnavailableScreen
        title="We can't load the admin area"
        description="You're still signed in. Check your connection and try again."
        onRetry={() => {
          void me.refetch();
        }}
      />
    );
  }

  if (!me.data?.isPlatformAdmin) {
    return <AdminForbidden />;
  }

  return (
    <div className="min-h-screen bg-cream">
      <header className="safe-top sticky top-0 z-20 border-b border-ink-100 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Logo to="/admin" responsive />
          <Badge tone="gold" className="hidden sm:inline-flex">
            <ShieldIcon size={12} /> {t("Platform")}
          </Badge>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {user?.email ? (
              <span className="hidden max-w-[220px] truncate text-xs text-ink-400 md:inline">
                {user.email}
              </span>
            ) : null}
            <LanguageSwitcher compact />
            <ThemeToggle />
            <Link
              to="/"
              aria-label="Home"
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-ink-600 transition hover:bg-ink-100 hover:text-ink-950"
            >
              <HomeIcon size={15} /> <span className="hidden sm:inline">{t("Home")}</span>
            </Link>
            <Link
              to="/dashboard/today"
              aria-label="Dashboard"
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-ink-600 transition hover:bg-ink-100 hover:text-ink-950"
            >
              <ChevronLeftIcon size={15} />{" "}
              <span className="hidden sm:inline">{t("Dashboard")}</span>
            </Link>
            <button
              type="button"
              onClick={() =>
                void signOut().then(() => navigate("/", { replace: true }))
              }
              className="inline-flex h-9 items-center rounded-lg px-2.5 text-xs font-medium text-ink-500 transition hover:bg-ink-100 hover:text-ink-900"
            >
              {t("Sign out")}
            </button>
          </div>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          {adminNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition duration-150 active:scale-[0.96]",
                  isActive
                    ? "bg-ink-950 text-paper"
                    : "text-ink-500 hover:bg-ink-100 hover:text-ink-950",
                )
              }
            >
              <item.icon size={15} />
              {t(item.label)}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

export function AdminSkeleton() {
  return <Skeleton className="h-48 w-full rounded-2xl" />;
}
