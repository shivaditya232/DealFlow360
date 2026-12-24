import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import OfflineBanner from './components/system/OfflineBanner';
import Login from './pages/auth/Login';
import Signup from './pages/auth/Signup';
import Dashboard from './pages/Dashboard';
import Portal from './pages/Portal';
import PortalNegotiationChatPage from './pages/portal/PortalNegotiationChatPage';
import QuotationsList from './pages/quotations/QuotationsList';
import QuotationDetail from './pages/quotations/QuotationDetail';
import NegotiationChatPage from './pages/quotations/NegotiationChatPage';
import ApprovalsList from './pages/approvals/ApprovalsList';
import ApprovalDetail from './pages/approvals/ApprovalDetail';
import DealHealth from './pages/dashboard/DealHealth';
import ReportsPage from './pages/reports/ReportsPage';
import AdminConfig from './pages/admin/AdminConfig';
import ProductsList from './pages/products/ProductsList';
import DiscountConfigPage from './pages/products/DiscountConfigPage';
import TeamPage from './pages/team/TeamPage';
import AppShell from './components/layout/AppShell';
import ProtectedRoute from './routes/ProtectedRoute';
import RoleGuard from './routes/RoleGuard';
import PageTitle from './components/system/PageTitle';
import BillingPage from './pages/billing/BillingPage';
import { ADMIN_ROLES, APPROVALS_ROLES, BILLING_ROLES, INTERNAL_ROLES, PRODUCTS_ROLES, TEAM_ROLES } from './config/roleAccess';


/**
 * Root Index Dispatcher — sends an authenticated user to their landing
 * (internal workspace vs customer portal) and anyone else to /login.
 */
function RootRedirect() {
  const { isAuthenticated, landing, isLoading } = useAuth();

  if (isLoading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={landing === 'PORTAL' ? '/portal' : '/dashboard'} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <OfflineBanner />
      <AuthProvider>
        <BrowserRouter>
          <PageTitle />
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />

            {/* Internal rep workspace — Dashboard, Quotations, Approvals,
                all inside AppShell's sidebar layout */}
            <Route
              element={
                <ProtectedRoute>
                  <RoleGuard allowedRoles={INTERNAL_ROLES}>
                    <AppShell />
                  </RoleGuard>
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/quotations" element={<QuotationsList />} />
              <Route path="/quotations/:id" element={<QuotationDetail />} />
              <Route path="/quotations/:id/negotiation" element={<NegotiationChatPage />} />
              <Route path="/deal-health" element={<DealHealth />} />
              <Route
                path="/approvals"
                element={
                  <RoleGuard allowedRoles={APPROVALS_ROLES}>
                    <ApprovalsList />
                  </RoleGuard>
                }
              />
              <Route
                path="/approvals/:id"
                element={
                  <RoleGuard allowedRoles={APPROVALS_ROLES}>
                    <ApprovalDetail />
                  </RoleGuard>
                }
              />
              <Route
                path="/reports"
                element={
                  <RoleGuard allowedRoles={APPROVALS_ROLES}>
                    <ReportsPage />
                  </RoleGuard>
                }
              />
              <Route
                path="/billing"
                element={
                  <RoleGuard allowedRoles={BILLING_ROLES}>
                    <BillingPage />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin"
                element={
                  <RoleGuard allowedRoles={ADMIN_ROLES}>
                    <AdminConfig />
                  </RoleGuard>
                }
              />
              <Route
                path="/products"
                element={
                  <RoleGuard allowedRoles={PRODUCTS_ROLES}>
                    <ProductsList />
                  </RoleGuard>
                }
              />
              <Route
                path="/products/config"
                element={
                  <RoleGuard allowedRoles={PRODUCTS_ROLES}>
                    <DiscountConfigPage />
                  </RoleGuard>
                }
              />
              <Route
                path="/team"
                element={
                  <RoleGuard allowedRoles={TEAM_ROLES}>
                    <TeamPage />
                  </RoleGuard>
                }
              />
            </Route>

            {/* Customer Portal — separate restricted view */}
            <Route
              path="/portal"
              element={
                <ProtectedRoute>
                  <RoleGuard allowCustomer={true}>
                    <Portal />
                  </RoleGuard>
                </ProtectedRoute>
              }
            />

            {/* Negotiation chat — a real standalone route/screen, deliberately
                outside the portal's pane-switching shell so it "pops out"
                as its own full-page conversation instead of just another
                embedded section. */}
            <Route
              path="/portal/quotations/:id/negotiation"
              element={
                <ProtectedRoute>
                  <RoleGuard allowCustomer={true}>
                    <PortalNegotiationChatPage />
                  </RoleGuard>
                </ProtectedRoute>
              }
            />

            {/* Root and Fallback Navigation */}
            <Route path="/" element={<RootRedirect />} />
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

