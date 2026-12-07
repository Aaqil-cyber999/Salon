import { Link, Navigate, NavLink, Outlet } from "react-router-dom";
import { useMe } from "../../lib/shop";
import { useAuth } from "../../lib/auth";
import { cn } from "../../lib/cn";
import { Logo } from "../../components/brand";
import { Badge, Card, Skeleton, Spinner } from "../../components/ui";
import {
  ChartIcon,
  ChevronLeftIcon,
  GlobeIcon,
  PlusIcon,
  ShieldIcon,
} from "../../components/icons";

const adminNav = [
  { to: "/admin", label: "Overview", icon: ChartIcon, end: true },
  { to: "/admin/shops", label: "Shops", icon: GlobeIcon, end: false },
  { to: "/admin/shops/new", label: "Create shop", icon: PlusIcon, end: true },
];

export default function AdminLayout() {
  const me = useMe();
  const { user, signOut } = useAuth();

  if (me.isLoading) {
    return (
      <div className="mx-auto flex min-h-screen max-w-5xl items-center justify-center">
        <Spinner className="h-7 w-7 text-brand-600" />
      </div>
    );
  }

  if (!me.data?.isPlatformAdmin) {
    return <Navigate to="/dashboard/today" replace />;
  }

  return (
    <div className="min-h-screen bg-cream">
      <header className="sticky top-0 z-20 border-b border-ink-100 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Logo to="/admin" />
          <Badge tone="gold" className="hidden sm:inline-flex">
            <ShieldIcon size={12} /> Platform
          </Badge>
          <div className="ml-auto flex items-center gap-2">
            {user?.email ? (
              <span className="hidden max-w-[220px] truncate text-xs text-ink-400 md:inline">
                {user.email}
              </span>
            ) : null}
            <Link
              to="/dashboard/today"
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-ink-600 transition hover:bg-ink-100 hover:text-ink-950"
            >
              <ChevronLeftIcon size={15} /> Dashboard
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex h-9 items-center rounded-lg px-2.5 text-xs font-medium text-ink-500 transition hover:bg-ink-100 hover:text-ink-900"
            >
              Sign out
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
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition",
                  isActive
                    ? "bg-ink-950 text-paper"
                    : "text-ink-500 hover:bg-ink-100 hover:text-ink-950",
                )
              }
            >
              <item.icon size={15} />
              {item.label}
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

export function AdminForbidden() {
  return (
    <Card className="p-6">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
        <ShieldIcon size={20} />
      </div>
      <h1 className="mt-4 text-xl font-semibold text-ink-950">Admins only</h1>
      <p className="mt-2 text-sm text-ink-500">
        Your account does not have platform administrator access.
      </p>
    </Card>
  );
}

export function AdminSkeleton() {
  return <Skeleton className="h-48 w-full rounded-2xl" />;
}
