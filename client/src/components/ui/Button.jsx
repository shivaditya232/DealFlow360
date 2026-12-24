import React from 'react';

/**
 * Enterprise Button Component
 * Supports primary (solid ink), secondary, outline, ghost, and danger variants
 * with accessible loading feedback and icon alignment.
 */
export default function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  loadingText,
  disabled = false,
  icon = null,
  iconPosition = 'start',
  className = '',
  ...props
}) {
  const classes = [
    'df-btn',
    `df-btn-${variant}`,
    `df-btn-${size}`,
    fullWidth ? 'df-btn-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const isDisabled = disabled || loading;
  const hasChildren = children !== undefined && children !== null && children !== '';

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading}
      className={classes}
      {...props}
    >
      {loading ? (
        <>
          <span className="df-btn-spinner" aria-hidden="true" />
          {(loadingText || hasChildren) && <span>{loadingText || children}</span>}
        </>
      ) : (
        <>
          {icon && iconPosition === 'start' && (
            <span className="df-btn-icon df-btn-icon-start" aria-hidden="true">
              {icon}
            </span>
          )}
          {hasChildren && <span>{children}</span>}
          {icon && iconPosition === 'end' && (
            <span className="df-btn-icon df-btn-icon-end" aria-hidden="true">
              {icon}
            </span>
          )}
        </>
      )}
    </button>
  );
}
