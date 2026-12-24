import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Accessible Portal Modal
 * - Renders into document.body via createPortal so ancestor overflow/transform never clips it.
 * - Locks background page scroll while open.
 * - Restores keyboard focus to the trigger element on close.
 * - Supports preventClose so in-flight mutations can't be dismissed accidentally.
 */
export default function Modal({ open, onClose, title, preventClose = false, children }) {
  const titleId = useId();
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Focus the modal container on open so keyboard navigation stays inside.
    dialogRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !preventClose) {
        onClose?.();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open, onClose, preventClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="df-modal-overlay"
      onMouseDown={(e) => {
        if (!preventClose && e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className="df-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="df-modal-header">
          <h2 id={titleId} className="df-modal-title">
            {title}
          </h2>
          <button
            type="button"
            className="df-icon-btn"
            onClick={onClose}
            disabled={preventClose}
            aria-label="Close dialog"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
