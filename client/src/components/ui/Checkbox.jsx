import React, { useId } from 'react';

/**
 * Accessible Checkbox Component
 */
export default function Checkbox({
  id,
  name,
  label,
  checked,
  onChange,
  disabled = false,
  className = '',
  ...props
}) {
  const generatedId = useId();
  const checkboxId = id || (name ? `df-checkbox-${name}` : `df-checkbox-${generatedId}`);

  return (
    <label htmlFor={checkboxId} className={`df-checkbox-label ${className}`.trim()}>
      <input
        id={checkboxId}
        name={name}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="df-checkbox"
        {...props}
      />
      {label && <span>{label}</span>}
    </label>
  );
}
