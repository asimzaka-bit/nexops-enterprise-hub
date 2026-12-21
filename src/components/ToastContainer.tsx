import { AlertCircle, Check, Info, X } from 'lucide-react';
import { ToastMessage } from '../types/nexops';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

function resolveSuccessSubtitle(toast: ToastMessage): string {
  const cleanTitle = toast.title.trim();
  const cleanDesc = (toast.description ?? '').trim();
  if (!cleanTitle || /^success!?$/i.test(cleanTitle)) {
    return cleanDesc || 'Action completed successfully.';
  }
  if (!cleanDesc) {
    return cleanTitle;
  }
  if (cleanDesc.toLowerCase().includes(cleanTitle.toLowerCase())) {
    return cleanDesc;
  }
  return `${cleanTitle} — ${cleanDesc}`;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="no-print pointer-events-none fixed top-[72px] right-3 left-3 z-[70] flex flex-col gap-2.5 sm:top-[76px] sm:right-6 sm:left-auto sm:w-full sm:max-w-[360px]"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => {
        const durationMs = toast.durationMs ?? 4200;
        const isSuccess = toast.variant === 'success';

        const topBarColorClass =
          toast.variant === 'success'
            ? 'bg-emerald-500'
            : toast.variant === 'error'
              ? 'bg-rose-500'
              : toast.variant === 'warning'
                ? 'bg-amber-500'
                : 'bg-[#0F172A] dark:bg-indigo-500';

        const badgeClass =
          toast.variant === 'success'
            ? 'bg-emerald-500 text-white ring-4 ring-emerald-50 dark:ring-emerald-950/70'
            : toast.variant === 'error'
              ? 'bg-rose-500 text-white ring-4 ring-rose-50 dark:ring-rose-950/70'
              : toast.variant === 'warning'
                ? 'bg-amber-500 text-white ring-4 ring-amber-50 dark:ring-amber-950/70'
                : 'bg-[#0F172A] text-white ring-4 ring-slate-100 dark:bg-indigo-600 dark:ring-indigo-950/70';

        const displayTitle = isSuccess ? 'Success!' : toast.title;
        const displayDescription = isSuccess
          ? resolveSuccessSubtitle(toast)
          : toast.description;

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto relative overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xl transition-[opacity,transform] duration-200 dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Subtle Top Auto-Dismiss Progress Indicator */}
            <div className="h-[3px] w-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`nexops-toast-progress h-full w-full ${topBarColorClass}`}
                style={{
                  animation: `nexops-toast-progress ${durationMs}ms linear forwards`,
                }}
              />
            </div>

            <div className="flex items-start gap-3 px-4 py-3">
              <div
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-2xs ${badgeClass}`}
                aria-hidden="true"
              >
                {toast.variant === 'success' && <Check className="h-4 w-4 stroke-[2.75]" />}
                {toast.variant === 'error' && <X className="h-4 w-4 stroke-[2.75]" />}
                {toast.variant === 'warning' && <AlertCircle className="h-4 w-4 stroke-[2.25]" />}
                {toast.variant === 'info' && <Info className="h-4 w-4 stroke-[2.25]" />}
              </div>

              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-sm font-bold leading-snug text-[#0F172A] dark:text-slate-100">
                  {displayTitle}
                </p>
                {displayDescription && (
                  <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {displayDescription}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
                className="-mr-1 shrink-0 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#0F172A] dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
