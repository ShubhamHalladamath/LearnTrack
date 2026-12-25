import React from 'react';
import Modal from './Modal';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  extraAction = null,
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <div className="space-y-4">
        <p className="text-sm text-botanical-body leading-relaxed">{message}</p>
        {extraAction && <div className="pt-1">{extraAction}</div>}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-sage-border/70">
          <button type="button" onClick={onClose} className="lt-btn-secondary" disabled={loading}>
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={variant === 'danger' ? 'lt-btn-danger' : 'lt-btn-primary'}
            disabled={loading}
          >
            {loading ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
