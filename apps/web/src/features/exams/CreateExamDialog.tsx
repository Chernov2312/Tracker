import { useMutation } from '@tanstack/react-query';
import { parseTicketsText, type CreateExamInput, type ExamDto } from '@tracker/shared';
import { AlertCircle, Calendar, FileText, Loader2, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  type CreateExamFieldErrors,
  type CreateExamFormValues,
  validateCreateExamForm,
} from './examValidation.js';

interface CreateExamDialogProps {
  open: boolean;
  onClose: () => void;
  accessToken?: string | null;
  onCreated?: (exam: ExamDto) => void;
}

function formatTicketNumber(index: number): string {
  return `#${String(index).padStart(2, '0')}`;
}

async function submitCreateExam(
  input: CreateExamInput,
  accessToken?: string | null,
): Promise<ExamDto> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch('/api/exams', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify(input),
  });

  const body = (await response.json().catch(() => null)) as
    | { exam?: ExamDto; id?: string; title?: string; examDate?: string; userId?: string; createdAt?: string }
    | null;

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('Сессия истекла. Войдите в аккаунт заново.');
    }
    if (response.status === 400) {
      throw new Error('Проверьте название, дату и список билетов.');
    }
    throw new Error('Не удалось создать экзамен. Попробуйте ещё раз.');
  }

  const exam = body?.exam ?? (body?.id ? (body as ExamDto) : null);
  if (!exam) {
    throw new Error('Некорректный ответ сервера');
  }

  return exam;
}

export function CreateExamDialog({
  open,
  onClose,
  accessToken,
  onCreated,
}: CreateExamDialogProps) {
  const [values, setValues] = useState<CreateExamFormValues>({
    title: '',
    examDate: '',
    rawTicketsText: '',
  });
  const [errors, setErrors] = useState<CreateExamFieldErrors>({});

  const parsedTickets = useMemo(
    () => parseTicketsText(values.rawTicketsText),
    [values.rawTicketsText],
  );

  const mutation = useMutation({
    mutationFn: (payload: CreateExamInput) =>
      submitCreateExam(payload, accessToken),
    onSuccess: (exam) => {
      setValues({ title: '', examDate: '', rawTicketsText: '' });
      setErrors({});
      onCreated?.(exam);
      onClose();
    },
  });

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !mutation.isPending) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, mutation.isPending, onClose]);

  if (!open) {
    return null;
  }

  function updateField(field: keyof CreateExamFormValues, nextValue: string) {
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);

    if (mutation.isError) {
      mutation.reset();
    }

    if (errors[field]) {
      const validation = validateCreateExamForm(nextValues);
      setErrors((prev) => ({
        ...prev,
        [field]: validation.errors[field],
      }));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateCreateExamForm(values);
    setErrors(validation.errors);

    if (!validation.success) {
      return;
    }

    mutation.mutate(validation.data);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !mutation.isPending) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-exam-dialog-title"
        className="animate-enter w-full max-w-xl rounded-xl border border-border bg-surface p-6 shadow-xl"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="create-exam-dialog-title"
              className="text-lg font-semibold tracking-tight text-fg"
            >
              Новый экзамен
            </h2>
            <p className="mt-0.5 text-sm text-fg-secondary">
              Укажите предмет, дату и вставьте список вопросов — нумерация очистится автоматически.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            aria-label="Закрыть окно"
            className="rounded-md p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="exam-title" className="block text-sm font-medium text-fg">
                Предмет
              </label>
              <input
                id="exam-title"
                name="title"
                type="text"
                placeholder="Например, Матанализ"
                value={values.title}
                onChange={(event) => updateField('title', event.target.value)}
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? 'exam-title-error' : undefined}
                className={`mt-1.5 w-full rounded-lg border bg-surface-elevated px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                  errors.title ? 'border-danger-solid' : 'border-border hover:border-fg-muted'
                }`}
              />
              {errors.title && (
                <p id="exam-title-error" role="alert" className="mt-1.5 text-xs text-danger-fg">
                  {errors.title}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="exam-date" className="block text-sm font-medium text-fg">
                Дата сдачи
              </label>
              <div className="relative mt-1.5">
                <Calendar
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
                />
                <input
                  id="exam-date"
                  name="examDate"
                  type="date"
                  min="2000-01-01"
                  max="9999-12-31"
                  value={values.examDate}
                  onChange={(event) => updateField('examDate', event.target.value)}
                  aria-invalid={Boolean(errors.examDate)}
                  aria-describedby={errors.examDate ? 'exam-date-error' : undefined}
                  className={`w-full rounded-lg border bg-surface-elevated py-2 pl-9 pr-3 font-mono text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                    errors.examDate ? 'border-danger-solid' : 'border-border hover:border-fg-muted'
                  }`}
                />
              </div>
              {errors.examDate && (
                <p id="exam-date-error" role="alert" className="mt-1.5 text-xs text-danger-fg">
                  {errors.examDate}
                </p>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="exam-tickets" className="block text-sm font-medium text-fg">
                Список билетов
              </label>
              <span className="font-mono text-xs tabular-nums text-fg-muted">
                Распознано: {parsedTickets.length}
              </span>
            </div>
            <textarea
              id="exam-tickets"
              name="rawTicketsText"
              rows={6}
              placeholder={'1. Предел последовательности\n2. Непрерывность функции\n- Формула Тейлора'}
              value={values.rawTicketsText}
              onChange={(event) => updateField('rawTicketsText', event.target.value)}
              aria-invalid={Boolean(errors.rawTicketsText)}
              aria-describedby={errors.rawTicketsText ? 'exam-tickets-error' : undefined}
              className={`mt-1.5 w-full resize-y rounded-lg border bg-surface-elevated px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                errors.rawTicketsText ? 'border-danger-solid' : 'border-border hover:border-fg-muted'
              }`}
            />
            {errors.rawTicketsText && (
              <p id="exam-tickets-error" role="alert" className="mt-1.5 text-xs text-danger-fg">
                {errors.rawTicketsText}
              </p>
            )}
          </div>

          {parsedTickets.length > 0 && (
            <div className="rounded-lg border border-border bg-surface-muted/60 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
                <FileText aria-hidden="true" className="size-3.5" />
                Предпросмотр списка ({parsedTickets.length})
              </div>
              <ul className="max-h-36 space-y-1 overflow-y-auto pr-1 text-xs text-fg-secondary">
                {parsedTickets.map((ticket) => (
                  <li key={ticket.orderIndex} className="flex items-baseline gap-2">
                    <span className="shrink-0 font-mono tabular-nums text-fg-muted">
                      {formatTicketNumber(ticket.orderIndex)}
                    </span>
                    <span className="truncate">{ticket.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {mutation.isError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-bd bg-danger-bg px-3 py-2 text-xs text-danger-fg"
            >
              <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>{mutation.error.message}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={mutation.isPending}
              className="spring-btn rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="spring-btn inline-flex items-center gap-2 rounded-lg bg-cta px-4 py-2 text-sm font-medium text-cta-fg hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              {mutation.isPending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              {mutation.isPending ? 'Создаём…' : 'Создать экзамен'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
