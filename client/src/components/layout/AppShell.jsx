import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  ShieldCheck,
  Activity,
  BarChart3,
  CreditCard,
  Settings,
  Package,
  Users,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  ADMIN_ROLES,
  APPROVALS_ROLES,
  BILLING_ROLES,
  PRODUCTS_ROLES,
  TEAM_ROLES,
} from '../../config/roleAccess';

const MobileNavContext = createContext({
  isOpen: false,
  open: () => {},
  close: () => {},
  toggle: () => {},
});

export function useMobileNav() {
  return useContext(MobileNavContext);
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/quotations', label: 'Quotations', icon: FileText },
  { to: '/approvals', label: 'Approvals', icon: ShieldCheck, roles: APPROVALS_ROLES },
  { to: '/deal-health', label: 'Deal Health', icon: Activity },
  { to: '/reports', label: 'Reports', icon: BarChart3, roles: APPROVALS_ROLES },
  { to: '/billing', label: 'Billing', icon: CreditCard, roles: BILLING_ROLES },
  { to: '/admin', label: 'Admin & Stock', icon: Settings, roles: ADMIN_ROLES },
  { to: '/products', label: 'Products', icon: Package, roles: PRODUCTS_ROLES },
  { to: '/team', label: 'Team', icon: Users, roles: TEAM_ROLES },
];

function initials(name = '') {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const role = user?.role;
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const open = useCallback(() => setMobileOpen(true), []);
  const close = useCallback(() => setMobileOpen(false), []);
  const toggle = useCallback(() => setMobileOpen((prev) => !prev), []);

  const mobileNavValue = useMemo(
    () => ({ isOpen: mobileOpen, open, close, toggle }),
    [mobileOpen, open, close, toggle]
  );

  const sidebarContent = (
    <>
      <div className="df-sidebar-brand">
        <div className="df-brand-foil-frame">
          <div className="df-sidebar-brand-mark" aria-hidden="true">
            D
          </div>
        </div>
        <div className="df-sidebar-brand-copy">
          <div className="df-sidebar-brand-text">DealFlow360</div>
          <div className="df-sidebar-brand-sub">Sales Operations</div>
        </div>
        <button
          type="button"
          className="df-icon-btn df-mobile-close-btn"
          onClick={close}
          aria-label="Close navigation menu"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <nav className="df-sidebar-nav" aria-label="Primary navigation">
        {visibleItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={close}
            className={({ isActive }) => `df-nav-item${isActive ? ' active' : ''}`}
          >
            <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="df-sidebar-bottom">
        <button type="button" className="df-nav-item df-nav-logout" onClick={logout}>
          <LogOut size={17} strokeWidth={1.9} aria-hidden="true" />
          <span>Log out</span>
        </button>

        <div className="df-sidebar-footer">
          <div className="df-avatar" aria-hidden="true">
            {initials(user?.name)}
          </div>
          <div className="df-sidebar-user">
            <div className="df-sidebar-user-name">{user?.name || 'Team Member'}</div>
            <div className="df-sidebar-user-role">
              {(role || 'staff').replace(/_/g, ' ').toLowerCase()}
            </div>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <MobileNavContext.Provider value={mobileNavValue}>
      <div className="df-app">
        <aside className="df-sidebar" aria-label="Workspace sidebar">
          {sidebarContent}
        </aside>

        {mobileOpen && (
          <div className="df-drawer-backdrop" onClick={close} aria-hidden="true" />
        )}
        <aside
          id="df-mobile-drawer"
          className={`df-sidebar df-sidebar-drawer${mobileOpen ? ' open' : ''}`}
          aria-label="Mobile navigation"
          aria-hidden={!mobileOpen}
        >
          {sidebarContent}
        </aside>

        <div className="df-main">
          <Outlet />
        </div>
      </div>
    </MobileNavContext.Provider>
  );
}
