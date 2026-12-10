import type { ExamDto, UpdateExamInput } from '@tracker/shared';
import { AlertCircle, Calendar, Loader2, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';

interface EditExamDialogProps {
  open: boolean;
  exam: ExamDto | null;
  isSaving?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (input: UpdateExamInput) => void;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function EditExamDialog({
  open,
  exam,
  isSaving = false,
  error = null,
  onClose,
  onSave,
}: EditExamDialogProps) {
  const [title, setTitle] = useState(exam?.title ?? '');
  const [examDate, setExamDate] = useState(exam?.examDate ?? '');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (open && exam) {
      setTitle(exam.title);
      setExamDate(exam.examDate);
      setValidationError(null);
    }
    // Intentionally sync only when dialog opens or switches to another exam,
    // so background refetches do not wipe unsaved edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exam?.id]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isSaving, onClose]);

  if (!open || !exam) {
    return null;
  }

  const trimmedTitle = title.trim();
  const hasChanges = trimmedTitle !== exam.title || examDate !== exam.examDate;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!exam) return;

    if (!trimmedTitle) {
      setValidationError('Введите название предмета.');
      return;
    }
    if (!ISO_DATE_RE.test(examDate)) {
      setValidationError('Укажите корректную дату сдачи.');
      return;
    }

    const payload: UpdateExamInput = {};
    if (trimmedTitle !== exam.title) {
      payload.title = trimmedTitle;
    }
    if (examDate !== exam.examDate) {
      payload.examDate = examDate;
    }

    if (Object.keys(payload).length === 0) {
      onClose();
      return;
    }

    setValidationError(null);
    onSave(payload);
  }

  const displayError = validationError ?? error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-exam-dialog-title"
        className="animate-enter w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-xl"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="edit-exam-dialog-title"
              className="text-lg font-semibold tracking-tight text-fg"
            >
              Редактировать экзамен
            </h2>
            <p className="mt-0.5 text-sm text-fg-secondary">
              Измените название предмета или дату сдачи — билеты и прогресс сохранятся.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Закрыть окно"
            className="rounded-md p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="edit-exam-title" className="block text-sm font-medium text-fg">
              Предмет
            </label>
            <input
              id="edit-exam-title"
              name="title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (validationError) setValidationError(null);
              }}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface-elevated px-3 py-2 text-sm text-fg placeholder:text-fg-muted hover:border-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            />
          </div>

          <div>
            <label htmlFor="edit-exam-date" className="block text-sm font-medium text-fg">
              Дата сдачи
            </label>
            <div className="relative mt-1.5">
              <Calendar
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
              />
              <input
                id="edit-exam-date"
                name="examDate"
                type="date"
                min="2000-01-01"
                max="9999-12-31"
                value={examDate}
                onChange={(event) => {
                  setExamDate(event.target.value);
                  if (validationError) setValidationError(null);
                }}
                className="w-full rounded-lg border border-border bg-surface-elevated py-2 pl-9 pr-3 font-mono text-sm text-fg hover:border-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
              />
            </div>
          </div>

          {displayError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-bd bg-danger-bg px-3 py-2 text-xs text-danger-fg"
            >
              <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>{displayError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="spring-btn rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={isSaving || !hasChanges}
              className="spring-btn inline-flex items-center gap-2 rounded-lg bg-cta px-4 py-2 text-sm font-medium text-cta-fg hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              {isSaving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              {isSaving ? 'Сохраняем…' : 'Сохранить'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
