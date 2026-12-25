import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

const TOAST_STYLES = {
  success: {
    container: 'border-emerald-200 bg-white text-slate-900',
    accentBar: 'bg-naam-green',
    iconWrap: 'bg-emerald-50 text-naam-green',
    Icon: CheckCircle2,
    defaultTitle: 'Success',
  },
  error: {
    container: 'border-red-200 bg-white text-slate-900',
    accentBar: 'bg-red-600',
    iconWrap: 'bg-red-50 text-red-600',
    Icon: XCircle,
    defaultTitle: 'Action Blocked',
  },
  warning: {
    container: 'border-amber-200 bg-white text-slate-900',
    accentBar: 'bg-naam-amber',
    iconWrap: 'bg-amber-50 text-naam-amber',
    Icon: AlertTriangle,
    defaultTitle: 'Attention Required',
  },
  info: {
    container: 'border-blue-200 bg-white text-slate-900',
    accentBar: 'bg-blue-600',
    iconWrap: 'bg-blue-50 text-blue-600',
    Icon: Info,
    defaultTitle: 'Update',
  },
};

export default function ToastContainer() {
  const { toasts, removeToast } = useApp();

  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="no-print pointer-events-none fixed right-4 top-4 z-[1400] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 sm:right-5 sm:top-5"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
        const { Icon } = style;

        return (
          <div
            key={toast.id}
            role="status"
            className={`animate-toast-in pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-xl border p-3.5 shadow-elevated ${style.container}`}
          >
            <div
              className={`absolute bottom-0 left-0 top-0 w-1 ${style.accentBar}`}
            />

            <div
              className={`ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.iconWrap}`}
            >
              <Icon className="h-4.5 w-4.5" />
            </div>

            <div className="min-w-0 flex-1 pr-1">
              <p className="text-xs font-bold tracking-tight text-slate-900">
                {toast.title || style.defaultTitle}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                {toast.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}