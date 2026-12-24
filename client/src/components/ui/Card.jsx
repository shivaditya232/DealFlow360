import React from 'react';

/**
 * Clean layered surface card.
 * `foil` adds the signature 1px prismatic foil edge on featured highlights.
 */
export default function Card({ foil = false, glass = false, className = '', children, ...props }) {
  if (foil) {
    return (
      <div className="df-foil-frame">
        <div className={['df-card df-card-foil-inner', className].filter(Boolean).join(' ')} {...props}>
          {children}
        </div>
      </div>
    );
  }
  const base = glass ? 'df-card' : 'df-card-solid';
  return (
    <div className={[base, className].filter(Boolean).join(' ')} {...props}>
      {children}
    </div>
  );
}
