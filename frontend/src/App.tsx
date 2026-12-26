import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";
import { Skeleton } from "@/components/ui/Skeleton";
import { ToastProvider } from "@/components/ui/Toast";
import { AuthProvider } from "@/contexts/AuthContext";
import { PublicLayout } from "@/layouts/PublicLayout";
import { HomePage } from "@/pages/public/HomePage";

// Lazy-loaded Public & Auth Pages
const AboutPage = lazy(() => import("@/pages/public/AboutPage").then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import("@/pages/public/ContactPage").then((m) => ({ default: m.ContactPage })));
const DesignSystemPage = lazy(() => import("@/pages/public/DesignSystemPage").then((m) => ({ default: m.DesignSystemPage })));
const FaqPage = lazy(() => import("@/pages/public/FaqPage").then((m) => ({ default: m.FaqPage })));
const PrivacyPolicyPage = lazy(() => import("@/pages/public/PrivacyPolicyPage").then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsPage = lazy(() => import("@/pages/public/TermsPage").then((m) => ({ default: m.TermsPage })));
const TrackComplaintPage = lazy(() => import("@/pages/public/TrackComplaintPage").then((m) => ({ default: m.TrackComplaintPage })));
const LoginPage = lazy(() => import("@/pages/auth/LoginPage").then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import("@/pages/auth/RegisterPage").then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import("@/pages/auth/ForgotPasswordPage").then((m) => ({ default: m.ForgotPasswordPage })));

// Lazy-loaded Role Layouts
const CitizenLayout = lazy(() => import("@/layouts/CitizenLayout").then((m) => ({ default: m.CitizenLayout })));
const AdminLayout = lazy(() => import("@/layouts/AdminLayout").then((m) => ({ default: m.AdminLayout })));
const WorkerLayout = lazy(() => import("@/layouts/WorkerLayout").then((m) => ({ default: m.WorkerLayout })));

// Lazy-loaded Citizen Dashboard Pages
const CitizenOverviewPage = lazy(() => import("@/dashboards/citizen/CitizenOverviewPage").then((m) => ({ default: m.CitizenOverviewPage })));
const CitizenReportPage = lazy(() => import("@/dashboards/citizen/CitizenReportPage").then((m) => ({ default: m.CitizenReportPage })));
const CitizenComplaintsPage = lazy(() => import("@/dashboards/citizen/CitizenComplaintsPage").then((m) => ({ default: m.CitizenComplaintsPage })));
const CitizenComplaintDetailPage = lazy(() => import("@/dashboards/citizen/CitizenComplaintDetailPage").then((m) => ({ default: m.CitizenComplaintDetailPage })));
const CitizenTrackPage = lazy(() => import("@/dashboards/citizen/CitizenTrackPage").then((m) => ({ default: m.CitizenTrackPage })));
const CitizenNotificationsPage = lazy(() => import("@/dashboards/citizen/CitizenNotificationsPage").then((m) => ({ default: m.CitizenNotificationsPage })));
const CitizenProfilePage = lazy(() => import("@/dashboards/citizen/CitizenProfilePage").then((m) => ({ default: m.CitizenProfilePage })));

// Lazy-loaded Admin Dashboard Pages
const AdminOverviewPage = lazy(() => import("@/dashboards/admin/AdminOverviewPage").then((m) => ({ default: m.AdminOverviewPage })));
const AdminComplaintsPage = lazy(() => import("@/dashboards/admin/AdminComplaintsPage").then((m) => ({ default: m.AdminComplaintsPage })));
const AdminComplaintDetailPage = lazy(() => import("@/dashboards/admin/AdminComplaintDetailPage").then((m) => ({ default: m.AdminComplaintDetailPage })));
const AdminDuplicatesPage = lazy(() => import("@/dashboards/admin/AdminDuplicatesPage").then((m) => ({ default: m.AdminDuplicatesPage })));
const AdminWorkersPage = lazy(() => import("@/dashboards/admin/AdminWorkersPage").then((m) => ({ default: m.AdminWorkersPage })));
const AdminAssignmentsPage = lazy(() => import("@/dashboards/admin/AdminAssignmentsPage").then((m) => ({ default: m.AdminAssignmentsPage })));
const AdminVerificationPage = lazy(() => import("@/dashboards/admin/AdminVerificationPage").then((m) => ({ default: m.AdminVerificationPage })));
const AdminMapPage = lazy(() => import("@/dashboards/admin/AdminMapPage").then((m) => ({ default: m.AdminMapPage })));
const AdminNotificationsPage = lazy(() => import("@/dashboards/admin/AdminNotificationsPage").then((m) => ({ default: m.AdminNotificationsPage })));
const AdminAnalyticsPage = lazy(() => import("@/dashboards/admin/AdminAnalyticsPage").then((m) => ({ default: m.AdminAnalyticsPage })));
const AdminReportsPage = lazy(() => import("@/dashboards/admin/AdminReportsPage").then((m) => ({ default: m.AdminReportsPage })));
const AdminSettingsPage = lazy(() => import("@/dashboards/admin/AdminSettingsPage").then((m) => ({ default: m.AdminSettingsPage })));

// Lazy-loaded Worker Dashboard Pages
const WorkerOverviewPage = lazy(() => import("@/dashboards/worker/WorkerOverviewPage").then((m) => ({ default: m.WorkerOverviewPage })));
const WorkerTasksPage = lazy(() => import("@/dashboards/worker/WorkerTasksPage").then((m) => ({ default: m.WorkerTasksPage })));
const WorkerTaskDetailPage = lazy(() => import("@/dashboards/worker/WorkerTaskDetailPage").then((m) => ({ default: m.WorkerTaskDetailPage })));
const WorkerCompleteTaskPage = lazy(() => import("@/dashboards/worker/WorkerCompleteTaskPage").then((m) => ({ default: m.WorkerCompleteTaskPage })));
const WorkerHistoryPage = lazy(() => import("@/dashboards/worker/WorkerHistoryPage").then((m) => ({ default: m.WorkerHistoryPage })));
const WorkerNotificationsPage = lazy(() => import("@/dashboards/worker/WorkerNotificationsPage").then((m) => ({ default: m.WorkerNotificationsPage })));
const WorkerProfilePage = lazy(() => import("@/dashboards/worker/WorkerProfilePage").then((m) => ({ default: m.WorkerProfilePage })));

function RouteFallback() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-12">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-44 w-full" />
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/privacy" element={<PrivacyPolicyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/track" element={<TrackComplaintPage />} />
                <Route path="/design-system" element={<DesignSystemPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              </Route>

              {/* Complete Protected Citizen Dashboard */}
              <Route
                path="/citizen"
                element={
                  <ProtectedRoute allowedRoles={["citizen"]}>
                    <CitizenLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<CitizenOverviewPage />} />
                <Route path="report" element={<CitizenReportPage />} />
                <Route path="complaints" element={<CitizenComplaintsPage />} />
                <Route path="complaints/:complaintCode" element={<CitizenComplaintDetailPage />} />
                <Route path="track" element={<CitizenTrackPage />} />
                <Route path="notifications" element={<CitizenNotificationsPage />} />
                <Route path="profile" element={<CitizenProfilePage />} />
              </Route>

              {/* Complete Protected Admin Dashboard */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <AdminLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<AdminOverviewPage />} />
                <Route path="complaints" element={<AdminComplaintsPage />} />
                <Route path="complaints/:complaintCode" element={<AdminComplaintDetailPage />} />
                <Route path="duplicates" element={<AdminDuplicatesPage />} />
                <Route path="workers" element={<AdminWorkersPage />} />
                <Route path="assignments" element={<AdminAssignmentsPage />} />
                <Route path="verification" element={<AdminVerificationPage />} />
                <Route path="map" element={<AdminMapPage />} />
                <Route path="notifications" element={<AdminNotificationsPage />} />
                <Route path="analytics" element={<AdminAnalyticsPage />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
              </Route>

              {/* Complete Protected Worker Dashboard */}
              <Route
                path="/worker"
                element={
                  <ProtectedRoute allowedRoles={["worker"]}>
                    <WorkerLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<WorkerOverviewPage />} />
                <Route path="tasks" element={<WorkerTasksPage />} />
                <Route path="tasks/:assignmentId" element={<WorkerTaskDetailPage />} />
                <Route path="tasks/:assignmentId/complete" element={<WorkerCompleteTaskPage />} />
                <Route path="history" element={<WorkerHistoryPage />} />
                <Route path="notifications" element={<WorkerNotificationsPage />} />
                <Route path="profile" element={<WorkerProfilePage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
