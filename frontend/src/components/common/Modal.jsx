import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

const MODAL_SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-5xl',
};

// Escape and a click outside close a dialog. A dialog with a form closes only with its own buttons,
// so typed data is never lost by accident.
function useDialog(isOpen, onClose) {
  const root = useRef(null);
  const closeFromOutside = useCallback(() => {
    if (!root.current?.querySelector('form')) onClose?.();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      const isOnTop = [...dialogs].every((d) => d === root.current || Number(getComputedStyle(d).zIndex) < Number(getComputedStyle(root.current).zIndex));
      if (event.key === 'Escape' && isOnTop) closeFromOutside();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, closeFromOutside]);

  return { root, closeFromOutside };
}

export function Modal({
  isOpen,
  onClose,
  title,
  subtitle = '',
  size = 'lg',
  footer = null,
  hideCloseButton = false,
  className = '',
  children,
}) {
  const { root, closeFromOutside } = useDialog(isOpen, onClose);

  if (!isOpen) return null;

  const sizeClass = MODAL_SIZE_CLASSES[size] || MODAL_SIZE_CLASSES.lg;

  return (
    <div
      className="fixed inset-0 z-[1310] flex items-center justify-center p-3 sm:p-5"
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : 'Dialog'}
    >
      {/* Backdrop */}
      <div
        className="no-print fixed inset-0 bg-slate-900/55 backdrop-blur-[2px] transition-opacity"
        onClick={closeFromOutside}
        aria-hidden="true"
      />

      {/* Dialog Card */}
      <div
        className={`relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-naam-border bg-white shadow-2xl ${sizeClass} ${className}`}
      >
        {/* Header */}
        {(title || !hideCloseButton) && (
          <div className="no-print flex items-start justify-between gap-4 border-b border-naam-border bg-slate-50/70 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              {title && (
                <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                  {subtitle}
                </p>
              )}
            </div>

            {!hideCloseButton && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-naam-green/30"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {children}
        </div>

        {/* Optional Footer */}
        {footer && (
          <div className="no-print flex flex-wrap items-center justify-end gap-2.5 border-t border-naam-border bg-slate-50/80 px-5 py-3.5 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// "Are you sure?" before something that is hard to undo. With reasonLabel, a reason must be written first.
export function ConfirmDialog({ isOpen, onClose, onConfirm, title, confirmLabel, cancelLabel = 'Back', reasonLabel = '', danger = false, children }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (isOpen) setReason(''); }, [isOpen]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const result = await onConfirm(reason.trim());
    setBusy(false);
    if (result !== null) onClose(); // null = the server refused, so the typed reason stays
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2 text-sm text-slate-600">{children}</div>
        {reasonLabel && (
          <label className="block text-xs font-semibold text-slate-700">
            <span className="mb-1 block">{reasonLabel} *</span>
            <textarea rows={2} required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="input-field" />
          </label>
        )}
        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={onClose} className="btn-secondary">{cancelLabel}</button>
          <button type="submit" disabled={busy} className={danger ? 'rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50' : 'btn-primary'}>
            {busy ? 'Saving...' : confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function SlideOverDrawer({
  isOpen,
  onClose,
  title,
  subtitle = '',
  headerRight = null,
  footer = null,
  widthClass = 'max-w-2xl',
  children,
}) {
  const { root, closeFromOutside } = useDialog(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[1300] flex justify-end"
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : 'Details Drawer'}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px] transition-opacity"
        onClick={closeFromOutside}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <div
        className={`animate-drawer-in relative z-10 flex h-full w-full flex-col border-l border-naam-border bg-white shadow-2xl ${widthClass}`}
      >
        {/* Sticky Header */}
        <div className="flex items-start justify-between gap-3 border-b border-naam-border bg-slate-50/90 px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            {title && (
              <h2 className="text-base leading-snug [overflow-wrap:anywhere] sm:truncate sm:leading-normal font-bold tracking-tight text-slate-900 sm:text-lg">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {headerRight}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-naam-green/30"
                aria-label="Close drawer"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {children}
        </div>

        {/* Optional Footer */}
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-naam-border bg-slate-50/90 px-5 py-3.5 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export default Modal;