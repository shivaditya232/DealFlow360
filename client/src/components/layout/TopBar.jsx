import React from 'react';
import { Menu } from 'lucide-react';
import ThemeToggle from '../ui/ThemeToggle';
import { useMobileNav } from './AppShell';

export default function TopBar({ title, subtitle, actions }) {
  const { isOpen, toggle } = useMobileNav();

  return (
    <header className="df-topbar">
      <div className="df-topbar-left">
        <button
          type="button"
          className="df-icon-btn df-mobile-menu-btn"
          onClick={toggle}
          aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={isOpen}
          aria-controls="df-mobile-drawer"
        >
          <Menu size={17} strokeWidth={2} aria-hidden="true" />
        </button>
        <div className="df-topbar-titles">
          <h1 className="df-topbar-title">{title}</h1>
          {subtitle && <p className="df-topbar-subtitle">{subtitle}</p>}
        </div>
      </div>
      <div className="df-topbar-actions">
        {actions}
        <ThemeToggle />
      </div>
    </header>
  );
}
