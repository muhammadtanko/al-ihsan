import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./context/AuthContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { NavBar } from "./components/navBar";
import HomePage from "./pages/home";
import AboutPage from "./pages/about";
import ServicesPage from "./pages/services";
import ContactPage from "./pages/contact";
import MediaPage from "./pages/media";
import PaymentPage from "./pages/payment";
import MediaDetailPage from "./pages/mediaDetailPage";
import AlIhsanBoardPage from "./pages/boardPage";
import GetStartedPage from "./pages/getStartedPage";
import FacilitiesPage from "./pages/facilities";
import LoginPage from "./pages/login";
import SignupPage from "./pages/signup";
import EnrollPage from "./pages/enroll";
import DashboardPage from "./pages/dashboard";
import EnrollmentPage from "./pages/enrollment/EnrollmentPage";

import { ConsoleAuthProvider } from "./console/auth/ConsoleAuthContext";
import { ConsoleRoleRoute } from "./console/auth/ConsoleRoleRoute";
import { ConsoleDataProvider } from "./console/data/ConsoleDataContext";
import { ToastProvider } from "./console/components/Toast";
import ConsoleLayout from "./console/ConsoleLayout";
import ConsoleDashboardPage from "./console/pages/DashboardPage";
import CodeRequestsPage from "./console/pages/CodeRequestsPage";
import ReviewQueuePage from "./console/pages/ReviewQueuePage";
import ClaimsPage from "./console/pages/ClaimsPage";
import ConsoleEnrolleesPage from "./console/pages/EnrolleesPage";
import ConsoleFacilitiesPage from "./console/pages/FacilitiesPage";
import TransactionsPage from "./console/pages/TransactionsPage";
import HrPage from "./console/pages/HrPage";
import NotificationsPage from "./console/pages/NotificationsPage";
import FacilityPortalPage from "./console/pages/FacilityPortalPage";
import InvestigationsAdminPage from "./console/pages/InvestigationsAdminPage";
import AccessControlPage from "./console/pages/AccessControlPage";
import ActivitiesPage from "./console/pages/ActivitiesPage";
import ReportsPage from "./console/pages/ReportsPage";
import PriceListPage from "./console/pages/PriceListPage";
import PaymentsPage from "./console/pages/PaymentsPage";
import DocumentsPage from "./console/pages/DocumentsPage";
import ApprovedClaimsPage from "./console/pages/ApprovedClaimsPage";
import AuditPage from "./console/pages/AuditPage";

const queryClient = new QueryClient();

// Old /console/login links (bookmarks, history) land on the website's sign-in.
function LoginRedirect() {
  const location = useLocation();
  return <Navigate to="/login" state={location.state} replace />;
}

// The internal console renders its own header/sidebar, so the public
// marketing nav is hidden while inside it.
function SiteChrome() {
  const location = useLocation();
  if (location.pathname.startsWith("/console")) return null;
  return <NavBar />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <ConsoleAuthProvider>
        <Router>
          <SiteChrome />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/media" element={<MediaPage />} />
            <Route path="/staff" element={<AlIhsanBoardPage />} />
            <Route path="/media/:id" element={<MediaDetailPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/facilities" element={<FacilitiesPage />} />
            <Route path="/get-started" element={<GetStartedPage />} />
            <Route path="/enrollment" element={<EnrollmentPage />} />
            <Route path="/payment" element={<PaymentPage />} />

            {/* Auth */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />

            {/* Authenticated self-enrolment */}
            <Route
              path="/enroll"
              element={
                <ProtectedRoute>
                  <EnrollPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />

            {/* Internal console — TPA operations, staff-only, signed in against the API
                (JWT) with per-person page access enforced by the server. The toast and data
                providers sit above the login route so every screen shares them. */}
            <Route
              path="/console"
              element={
                <ToastProvider>
                  <ConsoleDataProvider>
                    <Outlet />
                  </ConsoleDataProvider>
                </ToastProvider>
              }
            >
              {/* The console sign-in now lives on the website's /login. */}
              <Route path="login" element={<LoginRedirect />} />
              <Route element={<ConsoleLayout />}>
                <Route index element={<Navigate to="dashboard" replace />} />
              <Route
                path="dashboard"
                element={
                  <ConsoleRoleRoute screen="dashboard">
                    <ConsoleDashboardPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="requests"
                element={
                  <ConsoleRoleRoute screen="requests">
                    <CodeRequestsPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="queue"
                element={
                  <ConsoleRoleRoute screen="queue">
                    <ReviewQueuePage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="claims"
                element={
                  <ConsoleRoleRoute screen="claims">
                    <ClaimsPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="enrollees"
                element={
                  <ConsoleRoleRoute screen="enrollees">
                    <ConsoleEnrolleesPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="facilities"
                element={
                  <ConsoleRoleRoute screen="facilities">
                    <ConsoleFacilitiesPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="transactions"
                element={
                  <ConsoleRoleRoute screen="transactions">
                    <TransactionsPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="hr"
                element={
                  <ConsoleRoleRoute screen="hr">
                    <HrPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="notifications"
                element={
                  <ConsoleRoleRoute screen="notifications">
                    <NotificationsPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="facility-portal"
                element={
                  <ConsoleRoleRoute screen="facility-portal">
                    <FacilityPortalPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="investigation-prices"
                element={
                  <ConsoleRoleRoute screen="investigation-prices">
                    <InvestigationsAdminPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="approved-claims"
                element={
                  <ConsoleRoleRoute screen="approved-claims">
                    <ApprovedClaimsPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="audit"
                element={
                  <ConsoleRoleRoute screen="audit">
                    <AuditPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="activities"
                element={
                  <ConsoleRoleRoute screen="activities">
                    <ActivitiesPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="documents"
                element={
                  <ConsoleRoleRoute screen="documents">
                    <DocumentsPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="payments"
                element={
                  <ConsoleRoleRoute screen="payments">
                    <PaymentsPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="price-list"
                element={
                  <ConsoleRoleRoute screen="price-list">
                    <PriceListPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="reports"
                element={
                  <ConsoleRoleRoute screen="reports">
                    <ReportsPage />
                  </ConsoleRoleRoute>
                }
              />
              <Route
                path="access"
                element={
                  <ConsoleRoleRoute screen="access">
                    <AccessControlPage />
                  </ConsoleRoleRoute>
                }
              />
              </Route>
            </Route>
          </Routes>
        </Router>
      </ConsoleAuthProvider>
    </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
