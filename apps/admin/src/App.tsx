import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { isAuthorizedAdminSession } from "./services/session-policy";
import { AdminLayout } from "./components/layout/AdminLayout";
import { AdminLoginView } from "./features/auth/AdminLoginView";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { VerificationsPage } from "./features/verifications/VerificationsPage";
import { UsersPage } from "./features/users/UsersPage";
import { SellersPage } from "./features/sellers/SellersPage";
import { MarketsPage } from "./features/markets/MarketsPage";
import { BookingsPage } from "./features/bookings/BookingsPage";
import { OffersPage } from "./features/offers/OffersPage";
import { ReportsPage } from "./features/reports/ReportsPage";
import { AnalyticsPage } from "./features/analytics/AnalyticsPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { AuditLogsPage } from "./features/audit-logs/AuditLogsPage";
import { SupportPage } from "./features/support/SupportPage";
import { OtpMonitorPage } from "./features/otp/OtpMonitorPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const RequirePermission: React.FC<{
  permission?: string;
  children: React.ReactElement;
}> = ({ permission, children }) => {
  const { hasPermission } = useAuth();
  if (!hasPermission(permission)) {
    return (
      <div
        dir="rtl"
        className="bg-white rounded-2xl border border-red-100 p-8 text-center max-w-lg mx-auto mt-10"
      >
        <h2 className="text-lg font-extrabold text-red-700">
          غير مصرح لك بالوصول
        </h2>
        <p className="text-sm text-slate-600 mt-2">
          لا يملك حسابك الصلاحية المطلوبة لعرض هذه الصفحة.
        </p>
      </div>
    );
  }
  return children;
};

const AdminRouterShell: React.FC = () => {
  const { user, phase } = useAuth();

  // لا تُعرض أي صفحة إدارية قبل التحقق من المستخدم وصلاحياته عبر الخادم
  if (phase === "initializing") {
    return (
      <div
        dir="rtl"
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
          <p className="text-sm font-medium">
            جارٍ التحقق من المستخدم والصلاحيات…
          </p>
        </div>
      </div>
    );
  }

  if (!user || !isAuthorizedAdminSession(user)) {
    return <AdminLoginView />;
  }

  return (
    <AdminLayout>
      <Routes>
        <Route
          path="/"
          element={
            <RequirePermission permission="dashboard:view">
              <DashboardPage />
            </RequirePermission>
          }
        />
        <Route
          path="/users"
          element={
            <RequirePermission permission="users:read">
              <UsersPage />
            </RequirePermission>
          }
        />
        <Route
          path="/sellers"
          element={
            <RequirePermission permission="sellers:manage">
              <SellersPage />
            </RequirePermission>
          }
        />
        <Route
          path="/verifications"
          element={
            <RequirePermission permission="verifications:manage">
              <VerificationsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/markets"
          element={
            <RequirePermission permission="markets:read">
              <MarketsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/bookings"
          element={
            <RequirePermission permission="bookings:manage">
              <BookingsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/offers"
          element={
            <RequirePermission permission="offers:manage">
              <OffersPage />
            </RequirePermission>
          }
        />
        <Route
          path="/reports"
          element={
            <RequirePermission permission="reports:manage">
              <ReportsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/analytics"
          element={
            <RequirePermission permission="analytics:view">
              <AnalyticsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/settings"
          element={
            <RequirePermission permission="settings:manage">
              <SettingsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/audit-logs"
          element={
            <RequirePermission permission="audit-logs:view">
              <AuditLogsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/otp-monitor"
          element={
            <RequirePermission permission="otp-logs:view">
              <OtpMonitorPage />
            </RequirePermission>
          }
        />
        <Route
          path="/support"
          element={
            <RequirePermission permission="support:manage">
              <SupportPage />
            </RequirePermission>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AdminLayout>
  );
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AdminRouterShell />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
