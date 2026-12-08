import type { ReactNode } from "react";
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
import { ActiveShopProvider } from "./lib/shop";
import { ToastProvider } from "./components/ui";
import { RequireAuth } from "./pages/auth/RequireAuth";

import HomePage from "./pages/public/HomePage";
import ShopPage from "./pages/public/ShopPage";
import BookingPage from "./pages/public/BookingPage";
import FindBookingPage from "./pages/public/FindBookingPage";
import NotFoundPage from "./pages/public/NotFoundPage";

import LoginPage from "./pages/auth/LoginPage";
import SignupPage from "./pages/auth/SignupPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";

import DashboardLayout from "./pages/dashboard/DashboardLayout";
import TodayPage from "./pages/dashboard/TodayPage";
import UpcomingPage from "./pages/dashboard/UpcomingPage";
import AddBookingPage from "./pages/dashboard/AddBookingPage";
import ServicesPage from "./pages/dashboard/ServicesPage";
import StaffPage from "./pages/dashboard/StaffPage";
import CustomersPage from "./pages/dashboard/CustomersPage";
import StatsPage from "./pages/dashboard/StatsPage";
import HoursPage from "./pages/dashboard/HoursPage";
import TimeOffPage from "./pages/dashboard/TimeOffPage";
import ProfilePage from "./pages/dashboard/ProfilePage";
import SettingsPage from "./pages/dashboard/SettingsPage";
import SharePage from "./pages/dashboard/SharePage";
import AccountPage from "./pages/dashboard/AccountPage";
import MorePage from "./pages/dashboard/MorePage";
import OnboardingPage from "./pages/dashboard/OnboardingPage";

import AdminLayout from "./pages/admin/AdminLayout";
import AdminOverviewPage from "./pages/admin/AdminOverviewPage";
import AdminShopsPage from "./pages/admin/AdminShopsPage";
import AdminNewShopPage from "./pages/admin/AdminNewShopPage";
import AdminShopDetailPage from "./pages/admin/AdminShopDetailPage";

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

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              {/* Public */}
              <Route path="/" element={<HomePage />} />
              <Route path="/shop/:slug" element={<ShopPage />} />
              <Route path="/s/:slug" element={<LegacyShopRedirect />} />
              <Route path="/b/:token" element={<BookingPage />} />
              <Route path="/find-booking" element={<FindBookingPage />} />

              {/* Auth */}
              <Route path="/login" element={<LoginPage />} />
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
                <Route path="hours" element={<HoursPage />} />
                <Route path="time-off" element={<TimeOffPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="share" element={<SharePage />} />
                <Route path="account" element={<AccountPage />} />
                <Route path="more" element={<MorePage />} />
              </Route>

              {/* Platform admin */}
              <Route
                path="/admin"
                element={
                  <RequireAuth>
                    <AdminLayout />
                  </RequireAuth>
                }
              >
                <Route index element={<AdminOverviewPage />} />
                <Route path="shops" element={<AdminShopsPage />} />
                <Route path="shops/new" element={<AdminNewShopPage />} />
                <Route path="shops/:id" element={<AdminShopDetailPage />} />
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
