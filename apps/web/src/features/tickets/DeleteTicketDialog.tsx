import { AlertCircle, Loader2, Trash2, X } from 'lucide-react';
import { useEffect } from 'react';

interface DeleteTicketDialogProps {
  open: boolean;
  ticketNumber: string;
  ticketTitle: string;
  isDeleting?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeleteTicketDialog({
  open,
  ticketNumber,
  ticketTitle,
  isDeleting = false,
  error = null,
  onClose,
  onConfirm,
}: DeleteTicketDialogProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isDeleting, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-ticket-dialog-title"
        className="animate-enter w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-danger-bd bg-danger-bg text-danger-fg">
              <Trash2 aria-hidden="true" className="size-4" />
            </div>
            <div>
              <h2
                id="delete-ticket-dialog-title"
                className="text-base font-semibold tracking-tight text-fg"
              >
                Удалить билет {ticketNumber}?
              </h2>
              <p className="mt-1 text-sm text-fg-secondary">
                Билет <span className="font-medium text-fg">«{ticketTitle}»</span>, его шпаргалка и
                вопросы самопроверки будут удалены, а оставшиеся билеты перенумеруются.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            aria-label="Закрыть окно"
            className="rounded-md p-1 text-fg-muted hover:bg-surface-muted hover:text-fg disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-lg border border-danger-bd bg-danger-bg px-3 py-2 text-xs text-danger-fg"
          >
            <AlertCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="spring-btn rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="spring-btn inline-flex items-center gap-1.5 rounded-lg bg-danger-solid px-3.5 py-2 text-xs font-medium text-white hover:bg-danger-solid-hover disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger-solid"
          >
            {isDeleting && <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />}
            Удалить билет
          </button>
        </div>
      </div>
    </div>
  );
}
