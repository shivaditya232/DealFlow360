import React, { useId } from 'react';
import { AlertCircle } from 'lucide-react';

/**
 * Accessible Form Input Component
 * Automatically generates a stable id when none is provided so <label htmlFor>
 * and aria-describedby always connect reliably.
 */
export default function Input({
  id,
  name,
  label,
  type = 'text',
  value,
  onChange,
  onBlur,
  placeholder,
  error,
  helperText,
  required = false,
  disabled = false,
  autoComplete,
  startIcon = null,
  endAction = null,
  className = '',
  ...props
}) {
  const generatedId = useId();
  const inputId = id || (name ? `df-input-${name}` : `df-input-${generatedId}`);
  const errorId = error ? `${inputId}-error` : undefined;
  const helperId = !error && helperText ? `${inputId}-helper` : undefined;
  const describedBy = errorId || helperId;

  const inputClasses = [
    'df-input',
    error ? 'df-input-error' : '',
    startIcon ? 'df-input-has-start-icon' : '',
    endAction ? 'df-input-has-end-action' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="df-form-group">
      {label && (
        <label htmlFor={inputId} className="df-label">
          <span>
            {label}
            {required && (
              <span className="df-label-required" aria-hidden="true">
                *
              </span>
            )}
          </span>
        </label>
      )}

      <div className="df-input-wrapper">
        {startIcon && (
          <span className="df-input-start-icon" aria-hidden="true">
            {startIcon}
          </span>
        )}

        <input
          id={inputId}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          autoComplete={autoComplete}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
          className={inputClasses}
          {...props}
        />

        {endAction && <div className="df-input-end-action">{endAction}</div>}
      </div>

      {(error || helperText) && (
        <div className="df-input-feedback-slot">
          {error ? (
            <div id={errorId} className="df-error-text" role="alert">
              <AlertCircle size={14} aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : (
            <div id={helperId} className="df-helper-text">
              {helperText}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
