import { useMutation } from '@tanstack/react-query';
import { AppendTicketsSchema, parseTicketsText, type AppendTicketsInput, type ExamDto } from '@tracker/shared';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { appendTickets } from './examsApi.js';

interface AddTicketsDialogProps {
  exam: ExamDto;
  lastOrderIndex: number;
  accessToken: string | null;
  onClose: () => void;
  onAdded: () => void;
}

export function AddTicketsDialog({ exam, lastOrderIndex, accessToken, onClose, onAdded }: AddTicketsDialogProps) {
  const [rawTicketsText, setRawTicketsText] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const submittingRef = useRef(false);
  const parsedTickets = useMemo(() => parseTicketsText(rawTicketsText), [rawTicketsText]);

  const mutation = useMutation({
    mutationFn: (input: AppendTicketsInput) => appendTickets(exam.id, input, accessToken),
    onSuccess: () => { onAdded(); onClose(); },
    onSettled: () => { submittingRef.current = false; },
  });

  useEffect(() => {
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current!;
    dialog.showModal();
    inputRef.current?.focus();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    const input = AppendTicketsSchema.safeParse({ rawTicketsText });
    if (!input.success || parsedTickets.length === 0) {
      setFieldError(input.success
        ? 'Добавьте хотя бы один билет с текстом вопроса.'
        : 'В списке есть недопустимые символы. Удалите их и попробуйте снова.');
      inputRef.current?.focus();
      return;
    }
    submittingRef.current = true;
    mutation.mutate(input.data);
  }

  const secondaryButton = 'spring-btn rounded-lg border border-(--border) px-4 py-2 text-sm font-medium text-(--text-secondary) hover:bg-(--surface-muted) disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--text)';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="add-tickets-title"
      aria-describedby="add-tickets-description"
      className="add-tickets-dialog animate-enter m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto overscroll-contain rounded-xl border border-(--border) bg-(--surface) p-5 text-(--text) shadow-lg backdrop:bg-zinc-950/40 sm:p-6"
      onCancel={(event) => {
        event.preventDefault();
        if (!submittingRef.current) onClose();
      }}
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="add-tickets-title" className="text-balance text-lg font-semibold tracking-tight">Добавить билеты</h2>
          <p id="add-tickets-description" className="mt-1 wrap-anywhere text-sm text-(--text-secondary)">
            В экзамен «{exam.title}». Каждый вопрос — с новой строки.
          </p>
        </div>
        <button
          type="button"
          aria-label="Закрыть окно"
          onClick={onClose}
          disabled={mutation.isPending}
          className="shrink-0 rounded-md p-2 text-(--text-secondary) hover:bg-(--surface-muted) disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--text)"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <form noValidate onSubmit={handleSubmit} className="space-y-4" aria-busy={mutation.isPending}>
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label htmlFor="add-tickets-text" className="text-sm font-medium">Список билетов</label>
            <span aria-live="polite" className="font-mono text-xs tabular-nums text-(--text-secondary)">
              Распознано: {parsedTickets.length}
            </span>
          </div>
          <textarea
            ref={inputRef}
            id="add-tickets-text"
            name="rawTicketsText"
            autoComplete="off"
            rows={6}
            placeholder={'Билет №12: Предел функции\nВопрос 3) Непрерывность…'}
            value={rawTicketsText}
            disabled={mutation.isPending}
            onChange={(event) => {
              setRawTicketsText(event.target.value);
              setFieldError(null);
              if (mutation.isError) mutation.reset();
            }}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? 'add-tickets-error' : undefined}
            className="mt-2 w-full resize-y rounded-lg border border-(--border) bg-(--surface-elevated) px-3 py-2 text-sm text-(--text) placeholder:text-(--text-secondary) disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--text)"
          />
          {fieldError && <p id="add-tickets-error" role="alert" className="mt-1.5 text-sm">{fieldError}</p>}
        </div>

        {parsedTickets.length > 0 && (
          <section className="rounded-lg border border-(--border) bg-(--surface-muted) p-3">
            <h3 className="mb-2 text-xs font-medium text-(--text-secondary)">Предпросмотр новых билетов</h3>
            <ul aria-label="Предпросмотр новых билетов" className="max-h-40 space-y-2 overflow-y-auto overscroll-contain text-sm">
              {parsedTickets.map((ticket) => (
                <li key={ticket.orderIndex} className="flex items-baseline gap-2 [content-visibility:auto]">
                  <span className="shrink-0 font-mono text-xs tabular-nums text-(--text-secondary)">
                    #{String(lastOrderIndex + ticket.orderIndex).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 wrap-anywhere">{ticket.title}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {mutation.isError && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-(--border) px-3 py-2 text-sm">
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{mutation.error.message}</span>
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} disabled={mutation.isPending} className={secondaryButton}>Отмена</button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="spring-btn inline-flex items-center gap-2 rounded-lg bg-(--cta-bg) px-4 py-2 text-sm font-medium text-(--cta-fg) hover:bg-(--cta-hover) disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--text)"
          >
            {mutation.isPending && <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
            {mutation.isPending ? 'Добавляем…' : 'Добавить билеты'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
