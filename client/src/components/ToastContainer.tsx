import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed top-20 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      role="region"
      aria-label="Thông báo"
    >
      {toasts.map((toast) => {
        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#1DB954]" />
          ) : toast.type === 'warning' ? (
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
          ) : toast.type === 'error' ? (
            <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
          ) : (
            <Info className="h-5 w-5 shrink-0 text-sky-400" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-white/10 bg-[#242424] px-4 py-3 text-sm shadow-2xl"
          >
            {icon}
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-white">{toast.title}</p>
              {toast.message && (
                <p className="mt-0.5 text-xs leading-relaxed text-[#B3B3B3]">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded-md p-1 text-[#B3B3B3] transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Đóng thông báo"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
