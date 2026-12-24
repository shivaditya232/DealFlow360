import React from 'react';
import Modal from './Modal';
import Button from './Button';

/**
 * Themed Confirmation Dialog — replaces native browser window.confirm()
 * for destructive or irreversible actions (deletes, quote confirmation).
 */
export default function ConfirmModal({
  open,
  title = 'Confirm action',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  onConfirm,
  onClose,
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} preventClose={loading}>
      <p className="df-confirm-message">{message}</p>
      <div className="df-modal-actions">
        <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={variant === 'danger' ? 'danger' : 'primary'}
          size="sm"
          loading={loading}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
