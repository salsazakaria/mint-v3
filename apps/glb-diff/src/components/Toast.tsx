import { AlertCircle, Check, X } from 'lucide-react'
import type { ToastMessage } from '../types/comparator'

interface ToastStackProps {
  toasts: ToastMessage[]
  onDismiss: (id: number) => void
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null

  return (
    <div
      className="pointer-events-none fixed right-4 top-16 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-line-strong bg-raised px-3.5 py-2.5 shadow-[0_18px_40px_-18px_rgb(0_0_0_/_0.95)]"
        >
          {t.kind === 'error' ? (
            <AlertCircle
              className="mt-0.5 size-4 shrink-0 text-white"
              strokeWidth={1.6}
            />
          ) : (
            <Check
              className="mt-0.5 size-4 shrink-0 text-white"
              strokeWidth={1.6}
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium leading-snug text-white">
              {t.title}
            </p>
            {t.detail && (
              <p className="mt-0.5 text-[12px] leading-snug text-muted">
                {t.detail}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="mt-0.5 shrink-0 cursor-pointer rounded p-0.5 text-muted transition-colors hover:bg-control-hover hover:text-white"
          >
            <X className="size-3.5" strokeWidth={1.6} />
          </button>
        </div>
      ))}
    </div>
  )
}
