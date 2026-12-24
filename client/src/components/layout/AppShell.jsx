import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, FileText, ShieldCheck, Activity, BarChart3, Settings, Package, Users, LogOut, CreditCard, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ADMIN_ROLES, APPROVALS_ROLES, BILLING_ROLES, PRODUCTS_ROLES, TEAM_ROLES } from '../../config/roleAccess';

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
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '?';
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const role = user?.role;

  // Below 960px the sidebar is a drawer opened from the bar at the top.
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const visibleItems = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));

  return (
    <div className="df-app">
      {menuOpen && <div className="df-sidebar-backdrop" onClick={() => setMenuOpen(false)} />}
      <aside id="df-sidebar" className={`df-sidebar${menuOpen ? ' open' : ''}`}>
        <div className="df-sidebar-brand">
          <div className="df-sidebar-brand-mark">D</div>
          <div className="df-sidebar-brand-text">DealFlow360</div>
        </div>

        <nav className="df-sidebar-nav">
          {visibleItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => `df-nav-item${isActive ? ' active' : ''}`}
            >
              <Icon size={17} strokeWidth={2} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <button type="button" className="df-nav-item" onClick={logout} style={{ border: 'none', background: 'none', cursor: 'pointer', width: '100%' }}>
          <LogOut size={17} strokeWidth={2} />
          <span>Log out</span>
        </button>

        <div className="df-sidebar-footer">
          <div className="df-avatar">{initials(user?.name)}</div>
          <div className="df-sidebar-user">
            <div className="df-sidebar-user-name">{user?.name || 'User'}</div>
            <div className="df-sidebar-user-role">{(role || 'customer').replace('_', ' ').toLowerCase()}</div>
          </div>
        </div>
      </aside>

      <div className="df-main">
        <div className="df-mobile-bar">
          <button
            type="button"
            className="df-icon-btn"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="df-sidebar"
          >
            {menuOpen ? <X size={17} /> : <Menu size={17} />}
          </button>
          <span className="df-sidebar-brand-text">DealFlow360</span>
        </div>
        <Outlet />
      </div>
    </div>
  );
}
