import { useMutation } from '@tanstack/react-query';
import type { ExamDto } from '@tracker/shared';
import { AlertCircle, Calendar, FileText, Loader2, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  type CreateExamFieldErrors,
  type CreateExamFormValues,
  validateCreateExamForm,
} from './examValidation.js';
import { parseTicketsText } from './parseTickets.js';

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
  input: { title: string; examDate: string; rawTicketsText: string },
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
    mutationFn: (payload: { title: string; examDate: string; rawTicketsText: string }) =>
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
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
        className="animate-enter w-full max-w-xl rounded-xl border border-zinc-200 bg-white p-6 shadow-lg"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="create-exam-dialog-title"
              className="text-lg font-semibold tracking-tight text-zinc-950"
            >
              Новый экзамен
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              Укажите предмет, дату и вставьте список вопросов — нумерация очистится автоматически.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            aria-label="Закрыть окно"
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="exam-title" className="block text-sm font-medium text-zinc-950">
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
                className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                  errors.title ? 'border-red-500' : 'border-zinc-200 hover:border-zinc-300'
                }`}
              />
              {errors.title && (
                <p id="exam-title-error" role="alert" className="mt-1.5 text-xs text-red-600">
                  {errors.title}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="exam-date" className="block text-sm font-medium text-zinc-950">
                Дата сдачи
              </label>
              <div className="relative mt-1.5">
                <Calendar
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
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
                  className={`w-full rounded-lg border bg-white py-2 pl-9 pr-3 font-mono text-sm text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                    errors.examDate ? 'border-red-500' : 'border-zinc-200 hover:border-zinc-300'
                  }`}
                />
              </div>
              {errors.examDate && (
                <p id="exam-date-error" role="alert" className="mt-1.5 text-xs text-red-600">
                  {errors.examDate}
                </p>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="exam-tickets" className="block text-sm font-medium text-zinc-950">
                Список билетов
              </label>
              <span className="font-mono text-xs tabular-nums text-zinc-500">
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
              className={`mt-1.5 w-full resize-y rounded-lg border bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                errors.rawTicketsText ? 'border-red-500' : 'border-zinc-200 hover:border-zinc-300'
              }`}
            />
            {errors.rawTicketsText && (
              <p id="exam-tickets-error" role="alert" className="mt-1.5 text-xs text-red-600">
                {errors.rawTicketsText}
              </p>
            )}
          </div>

          {parsedTickets.length > 0 && (
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                <FileText aria-hidden="true" className="size-3.5" />
                Предпросмотр списка ({parsedTickets.length})
              </div>
              <ul className="max-h-36 space-y-1 overflow-y-auto pr-1 text-xs text-zinc-700">
                {parsedTickets.map((ticket) => (
                  <li key={ticket.orderIndex} className="flex items-baseline gap-2">
                    <span className="shrink-0 font-mono tabular-nums text-zinc-400">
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
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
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
              className="spring-btn rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="spring-btn inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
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
