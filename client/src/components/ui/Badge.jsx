import React from 'react';

export default function Badge({ variant = 'neutral', dot = false, className = '', children, ...props }) {
  return (
    <span className={`df-badge df-badge-${variant} ${className}`.trim()} {...props}>
      {dot && <span className="df-badge-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
