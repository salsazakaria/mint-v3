import { AlertTriangle, Info, X, XCircle } from 'lucide-react';
import type { ToastMessage } from '../types/brief';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-md w-[calc(100vw-2rem)]"
    >
      {toasts.map((t) => {
        const isErr = t.kind === 'error';
        const isWarn = t.kind === 'warn';
        const Icon = isErr ? XCircle : isWarn ? AlertTriangle : Info;
        const accent = isErr
          ? 'text-err border-err/35'
          : isWarn
            ? 'text-warn border-warn/35'
            : 'text-info border-info/35';

        return (
          <div
            key={t.id}
            role="alert"
            className={`glass rounded-xl border p-3.5 flex items-start gap-3 ${accent}`}
          >
            <Icon className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[12.5px] font-medium text-white">{t.title}</p>
              <p className="mt-0.5 text-[11.5px] text-muted leading-4">
                {t.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-1 text-dim hover:text-white hover:bg-raised transition-colors cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
