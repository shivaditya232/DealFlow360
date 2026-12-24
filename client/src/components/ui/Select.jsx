import React, { useId } from 'react';
import { AlertCircle, ChevronDown } from 'lucide-react';

/**
 * Accessible Form Select Component
 * Native <select> dressed to match Input with automatic id association and
 * theme-aware native popup support.
 */
export default function Select({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  error,
  helperText,
  required = false,
  disabled = false,
  placeholder,
  children,
  className = '',
  ...props
}) {
  const generatedId = useId();
  const selectId = id || (name ? `df-select-${name}` : `df-select-${generatedId}`);
  const errorId = error ? `${selectId}-error` : undefined;
  const helperId = !error && helperText ? `${selectId}-helper` : undefined;
  const describedBy = errorId || helperId;

  const selectClasses = ['df-input', 'df-select', error ? 'df-input-error' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="df-form-group">
      {label && (
        <label htmlFor={selectId} className="df-label">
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

      <div className="df-select-wrapper">
        <select
          id={selectId}
          name={name}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          required={required}
          disabled={disabled}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
          className={selectClasses}
          {...props}
        >
          {placeholder != null && <option value="">{placeholder}</option>}
          {children}
        </select>

        <span className="df-select-chevron" aria-hidden="true">
          <ChevronDown size={16} strokeWidth={2} />
        </span>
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
