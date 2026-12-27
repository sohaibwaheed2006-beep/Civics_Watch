/**
 * Shows the short messages in the corner. Pages send them with
 * hooks/use-toast.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X, LucideIcon } from 'lucide-react';
import { useToast, ToastType } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const LOOKS: Record<ToastType, { icon: LucideIcon; border: string; strip: string; ink: string }> = {
  success: { icon: CheckCircle2, border: 'border-emerald-200', strip: 'bg-emerald-500', ink: 'text-emerald-600' },
  error: { icon: AlertCircle, border: 'border-rose-200', strip: 'bg-rose-500', ink: 'text-rose-600' },
  warning: { icon: AlertTriangle, border: 'border-amber-200', strip: 'bg-amber-500', ink: 'text-amber-600' },
  info: { icon: Info, border: 'border-sky-200', strip: 'bg-sky-500', ink: 'text-sky-600' },
};

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToast();

  return createPortal(
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] flex flex-col gap-2 sm:left-auto sm:w-96"
    >
      {toasts.map((toast) => {
        const { icon: Icon, border, strip, ink } = LOOKS[toast.type];
        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : undefined}
            className={cn(
              'animate-in fade-in slide-in-from-bottom-2 pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl border bg-white p-4 pl-5 shadow-xl',
              border
            )}
          >
            {/* Coloured strip down the left edge: the type reads at a glance. */}
            <span aria-hidden="true" className={cn('absolute inset-y-0 left-0 w-1', strip)} />
            <Icon className={cn('h-5 w-5 shrink-0', ink)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              {toast.title && <p className="text-sm font-semibold text-slate-900">{toast.title}</p>}
              <p className={cn('break-words text-sm text-slate-600', toast.title && 'mt-0.5')}>{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="-m-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              aria-label="Dismiss message"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body
  );
};
