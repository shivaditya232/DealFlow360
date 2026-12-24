import React, { useState, useId } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import Input from './Input';

/**
 * Accessible Password Input with Visibility Toggle
 */
export default function PasswordInput({
  id,
  name = 'password',
  label = 'Password',
  value,
  onChange,
  onBlur,
  placeholder = '••••••••••••',
  error,
  helperText,
  required = false,
  disabled = false,
  autoComplete = 'current-password',
  className = '',
  ...props
}) {
  const generatedId = useId();
  const [showPassword, setShowPassword] = useState(false);

  const toggleVisibility = () => {
    if (disabled) return;
    setShowPassword((prev) => !prev);
  };

  const endAction = (
    <button
      type="button"
      onClick={toggleVisibility}
      disabled={disabled}
      className="df-input-action-btn"
      aria-label={showPassword ? 'Hide password' : 'Show password'}
      aria-pressed={showPassword}
      title={showPassword ? 'Hide password' : 'Show password'}
    >
      {showPassword ? (
        <EyeOff size={17} aria-hidden="true" />
      ) : (
        <Eye size={17} aria-hidden="true" />
      )}
    </button>
  );

  return (
    <Input
      id={id || `df-password-${generatedId}`}
      name={name}
      label={label}
      type={showPassword ? 'text' : 'password'}
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      placeholder={placeholder}
      error={error}
      helperText={helperText}
      required={required}
      disabled={disabled}
      autoComplete={autoComplete}
      endAction={endAction}
      className={className}
      {...props}
    />
  );
}
