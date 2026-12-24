import React from 'react';
import { Briefcase, Globe, Check, AlertCircle } from 'lucide-react';

export const ROLES_CONFIG = [
  {
    key: 'SALES_REP',
    accountType: 'INTERNAL',
    role: 'SALES_REP',
    label: 'Sales Rep / Team',
    badge: 'Internal Workspace',
    description: 'Join your company workspace (Admin approves), or create a new company as Admin.',
    icon: Briefcase,
  },
  {
    key: 'CUSTOMER',
    accountType: 'CUSTOMER',
    role: null,
    label: 'Customer',
    badge: 'Customer Portal',
    description: 'Review quotes, negotiate terms, track orders, and manage invoices.',
    icon: Globe,
  },
];

export default function AccountTypeSelector({
  value = null,
  onChange,
  onBlur,
  error = '',
  disabled = false,
}) {
  const handleSelect = (roleConfig) => {
    if (disabled || !onChange) return;
    onChange({
      key: roleConfig.key,
      accountType: roleConfig.accountType,
      role: roleConfig.role,
      label: roleConfig.label,
    });
  };

  const handleKeyDown = (e, idx) => {
    if (disabled) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const nextIdx = (idx + 1) % ROLES_CONFIG.length;
      const nextRole = ROLES_CONFIG[nextIdx];
      handleSelect(nextRole);
      document.getElementById(`role-option-${nextRole.key}`)?.focus();
    }
  };

  return (
    <div className="df-form-group df-role-selector-group">
      <div className="df-label-row">
        <span className="df-label" id="role-selector-label">
          <span>
            Account type
            <span className="df-label-required" aria-hidden="true">*</span>
          </span>
        </span>
        <span className="df-role-caption-hint">Select how you'll use DealFlow360</span>
      </div>

      <div
        className="df-role-cards-grid"
        role="radiogroup"
        aria-labelledby="role-selector-label"
        onBlur={onBlur}
      >
        {ROLES_CONFIG.map((roleItem, idx) => {
          const Icon = roleItem.icon;
          const isSelected = value === roleItem.key;

          return (
            <button
              key={roleItem.key}
              id={`role-option-${roleItem.key}`}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => handleSelect(roleItem)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`df-role-card${isSelected ? ' df-role-card-selected' : ''}`}
            >
              <div className="df-role-card-header">
                <div className="df-role-icon-box" aria-hidden="true">
                  <Icon size={16} strokeWidth={1.9} />
                </div>
                <span className="df-role-card-pill">{roleItem.badge}</span>
                <div className="df-role-radio-indicator" aria-hidden="true">
                  {isSelected && <Check size={11} strokeWidth={3} />}
                </div>
              </div>

              <div className="df-role-card-body">
                <span className="df-role-card-title">{roleItem.label}</span>
                <span className="df-role-card-desc">{roleItem.description}</span>
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="df-input-feedback-slot">
          <div className="df-error-text" role="alert">
            <AlertCircle size={14} aria-hidden="true" />
            <span>{error}</span>
          </div>
        </div>
      )}
    </div>
  );
}
