import React, { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Role-Based Route Guard
 * Supports exact backend roles:
 * - Internal roles: 'SALES_REP' | 'MANAGER' | 'FINANCE' | 'ADMIN'
 * - Customer: accountType === 'CUSTOMER' (role is null)
 */
export default function RoleGuard({
  allowedRoles = [],
  allowCustomer = false,
  children,
}) {
  const { accountType, role, landing, isLoading, logout } = useAuth();
  const location = useLocation();

  // Detect corrupted / half-hydrated sessions (token present without valid accountType or role)
  // so we cleanly reset to /login instead of triggering an infinite redirect loop.
  const isCorruptedSession =
    !isLoading &&
    (!accountType || (accountType === 'INTERNAL' && !role));

  useEffect(() => {
    if (isCorruptedSession) {
      logout();
    }
  }, [isCorruptedSession, logout]);

  if (isLoading) return null;

  if (isCorruptedSession) {
    return <Navigate to="/login" replace />;
  }

  if (accountType === 'CUSTOMER' && !allowCustomer) {
    return <Navigate to="/portal" replace />;
  }

  if (accountType === 'INTERNAL' && allowCustomer && allowedRoles.length === 0) {
    return <Navigate to="/dashboard" replace />;
  }

  if (allowedRoles.length > 0 && (!role || !allowedRoles.includes(role))) {
    const fallback = landing === 'PORTAL' ? '/portal' : '/dashboard';
    // Guard against self-redirect loops if the fallback itself is disallowed.
    if (location.pathname === fallback) {
      return <Navigate to="/login" replace />;
    }
    return <Navigate to={fallback} replace />;
  }

  return children ? children : <Outlet />;
}
