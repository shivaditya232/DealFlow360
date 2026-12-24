import React from 'react';

export default function EmptyState({ icon, title, description, action }) {
  return (
    <div className="df-empty-state">
      {icon && (
        <div className="df-empty-state-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <h3 className="df-empty-state-title">{title}</h3>
      {description && <p className="df-empty-state-desc">{description}</p>}
      {action}
    </div>
  );
}
