import { lazy, Suspense, type ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useParams,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/query";
import { AuthProvider } from "./lib/auth";
import { ThemeProvider } from "./lib/theme-mode";
import { ActiveShopProvider } from "./lib/shop";
import { Spinner, ToastProvider } from "./components/ui";
import { BrandMark } from "./components/brand";
import { InstallPrompt } from "./components/InstallPrompt";
import { LaunchRedirect } from "./components/LaunchRedirect";
import { WelcomeBack } from "./components/WelcomeBack";
import { UpdateNotice } from "./components/UpdateNotice";
import { ConnectionStatus } from "./components/ConnectionStatus";
import { RequireAuth } from "./pages/auth/RequireAuth";
import { RequirePlatformAdmin } from "./pages/admin/RequirePlatformAdmin";

/* Each screen ships as its own chunk, so the first visit never downloads the
 * whole product. Vite splits these imports at build time. */
const HomePage = lazy(() => import("./pages/public/HomePage"));
const ShopPage = lazy(() => import("./pages/public/ShopPage"));
const WalkInPage = lazy(() => import("./pages/public/WalkInPage"));
const BookingPage = lazy(() => import("./pages/public/BookingPage"));
const FindBookingPage = lazy(() => import("./pages/public/FindBookingPage"));
const ListYourShopPage = lazy(() => import("./pages/public/ListYourShopPage"));
const NotFoundPage = lazy(() => import("./pages/public/NotFoundPage"));

const LoginPage = lazy(() => import("./pages/auth/LoginPage"));
const AdminLoginPage = lazy(() => import("./pages/auth/AdminLoginPage"));
const SignupPage = lazy(() => import("./pages/auth/SignupPage"));
const ForgotPasswordPage = lazy(() => import("./pages/auth/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/auth/ResetPasswordPage"));

const DashboardLayout = lazy(() => import("./pages/dashboard/DashboardLayout"));
const TodayPage = lazy(() => import("./pages/dashboard/TodayPage"));
const UpcomingPage = lazy(() => import("./pages/dashboard/UpcomingPage"));
const AddBookingPage = lazy(() => import("./pages/dashboard/AddBookingPage"));
const ServicesPage = lazy(() => import("./pages/dashboard/ServicesPage"));
const StaffPage = lazy(() => import("./pages/dashboard/StaffPage"));
const CustomersPage = lazy(() => import("./pages/dashboard/CustomersPage"));
const StatsPage = lazy(() => import("./pages/dashboard/StatsPage"));
const AccountsPage = lazy(() => import("./pages/dashboard/AccountsPage"));
const HoursPage = lazy(() => import("./pages/dashboard/HoursPage"));
const TimeOffPage = lazy(() => import("./pages/dashboard/TimeOffPage"));
const ProfilePage = lazy(() => import("./pages/dashboard/ProfilePage"));
const SettingsPage = lazy(() => import("./pages/dashboard/SettingsPage"));
const SharePage = lazy(() => import("./pages/dashboard/SharePage"));
const AccountPage = lazy(() => import("./pages/dashboard/AccountPage"));
const MorePage = lazy(() => import("./pages/dashboard/MorePage"));
const OnboardingPage = lazy(() => import("./pages/dashboard/OnboardingPage"));

const AdminLayout = lazy(() => import("./pages/admin/AdminLayout"));
const AdminOverviewPage = lazy(() => import("./pages/admin/AdminOverviewPage"));
const AdminShopsPage = lazy(() => import("./pages/admin/AdminShopsPage"));
const AdminBookingsPage = lazy(
  () => import("./pages/admin/AdminBookingsPage"),
);
const AdminNewShopPage = lazy(() => import("./pages/admin/AdminNewShopPage"));
const AdminNotificationsPage = lazy(
  () => import("./pages/admin/AdminNotificationsPage"),
);
const AdminShopDetailPage = lazy(
  () => import("./pages/admin/AdminShopDetailPage"),
);

function Protected({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <ActiveShopProvider>{children}</ActiveShopProvider>
    </RequireAuth>
  );
}

/** Old public shop links keep working after the `/shop/:slug` rename. */
function LegacyShopRedirect() {
  const { slug = "" } = useParams();
  return <Navigate to={`/shop/${slug}`} replace />;
}

function RouteFallback() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <BrandMark size={44} />
      <Spinner className="h-7 w-7 text-brand-600" />
    </div>
  );
}

// "/" locally and on Cloudflare; "/Salon" when built for GitHub Pages.
const routerBase = import.meta.env.BASE_URL.replace(/\/+$/, "") || "/";

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <BrowserRouter basename={routerBase}>
            <LaunchRedirect />
            <WelcomeBack />
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                {/* Public */}
                <Route path="/" element={<HomePage />} />
                <Route path="/shop/:slug" element={<ShopPage />} />
                <Route path="/walkin/:slug" element={<WalkInPage />} />
                <Route path="/s/:slug" element={<LegacyShopRedirect />} />
                <Route path="/b/:token" element={<BookingPage />} />
                <Route path="/find-booking" element={<FindBookingPage />} />
                <Route path="/list-your-shop" element={<ListYourShopPage />} />

                {/* Auth */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                {/* Onboarding: authenticated, but outside the dashboard shell */}
                <Route
                  path="/onboarding"
                  element={
                    <Protected>
                      <OnboardingPage />
                    </Protected>
                  }
                />

                {/* Shop dashboard */}
                <Route
                  path="/dashboard"
                  element={
                    <Protected>
                      <DashboardLayout />
                    </Protected>
                  }
                >
                  <Route index element={<Navigate to="/dashboard/today" replace />} />
                  <Route path="today" element={<TodayPage />} />
                  <Route path="bookings" element={<UpcomingPage />} />
                  <Route
                    path="upcoming"
                    element={<Navigate to="/dashboard/bookings" replace />}
                  />
                  <Route path="add" element={<AddBookingPage />} />
                  <Route path="services" element={<ServicesPage />} />
                  <Route path="staff" element={<StaffPage />} />
                  <Route path="customers" element={<CustomersPage />} />
                  <Route path="stats" element={<StatsPage />} />
                  <Route path="accounts" element={<AccountsPage />} />
                  <Route path="hours" element={<HoursPage />} />
                  <Route path="time-off" element={<TimeOffPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="share" element={<SharePage />} />
                  <Route path="account" element={<AccountPage />} />
                  <Route path="more" element={<MorePage />} />
                </Route>

                {/* Platform admin — gated in the UI, enforced again by the API */}
                <Route
                  path="/admin"
                  element={
                    <RequireAuth loginPath="/admin/login">
                      <RequirePlatformAdmin>
                        <AdminLayout />
                      </RequirePlatformAdmin>
                    </RequireAuth>
                  }
                >
                  <Route index element={<AdminOverviewPage />} />
                  <Route path="shops" element={<AdminShopsPage />} />
                  <Route path="bookings" element={<AdminBookingsPage />} />
                  <Route path="notifications" element={<AdminNotificationsPage />} />
                  <Route path="shops/new" element={<AdminNewShopPage />} />
                  <Route path="shops/:id" element={<AdminShopDetailPage />} />
                </Route>

                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
            <UpdateNotice />
            <InstallPrompt />
            <ConnectionStatus />
          </BrowserRouter>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
