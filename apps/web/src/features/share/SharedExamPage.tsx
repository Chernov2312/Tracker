import type { SharedExamResponse } from '@tracker/shared';
import { Calendar, ChevronDown, Copy, Loader2 } from 'lucide-react';
import { MarkdownPreview } from '../tickets/MarkdownPreview.js';

interface SharedExamPageProps {
  exam: SharedExamResponse | null;
  isLoading: boolean;
  error: string | null;
  isCopying: boolean;
  copyError: string | null;
  onCopy: () => void;
}

function formatTicketNumber(orderIndex: number): string {
  return `#${String(orderIndex).padStart(2, '0')}`;
}

export function SharedExamPage({
  exam,
  isLoading,
  error,
  isCopying,
  copyError,
  onCopy,
}: SharedExamPageProps) {
  if (isLoading) {
    return (
      <div role="status" className="mx-auto flex max-w-sm items-center justify-center gap-2 py-12 text-sm text-fg-muted">
        <Loader2 aria-hidden="true" className="size-4 animate-spin" />
        Открываем экзамен…
      </div>
    );
  }

  if (error || !exam) {
    return (
      <div role="alert" className="mx-auto max-w-md rounded-xl border border-danger-bd bg-danger-bg p-6 text-center text-sm text-danger-fg">
        {error ?? 'Ссылка недействительна или доступ закрыт.'}
      </div>
    );
  }

  return (
    <div className="animate-enter space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-fg-muted">Публичная ссылка</p>
          <h1 className="mt-1 text-balance text-3xl font-bold tracking-tight text-fg">{exam.exam.title}</h1>
        </div>
        <button
          type="button"
          onClick={onCopy}
          disabled={isCopying}
          className="spring-btn inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-cta px-3 py-2 text-sm font-medium text-cta-fg hover:bg-cta-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg disabled:opacity-60"
        >
          {isCopying ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
          Скопировать себе
        </button>
      </div>

      {copyError && (
        <p role="alert" className="rounded-lg border border-danger-bd bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {copyError}
        </p>
      )}

      <section aria-label="Свойства экзамена" className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-2 text-xs font-medium text-fg-muted">
            <Calendar aria-hidden="true" className="size-3.5" />
            Дата сдачи
          </span>
          <span className="font-mono text-sm tabular-nums text-fg">{exam.exam.examDate}</span>
          <span className="font-mono text-xs tabular-nums text-fg-secondary">
            {exam.exam.ticketCount} бил.
          </span>
        </div>
      </section>

      {exam.tickets.length === 0 ? (
        <p role="status" className="rounded-xl border border-border bg-surface px-4 py-8 text-center text-sm text-fg-secondary">
          В этом экзамене пока нет билетов.
        </p>
      ) : (
        <ol className="space-y-2">
          {exam.tickets.map((ticket) => {
            const hasNotes = ticket.notes.trim().length > 0;
            const hasQuestions = ticket.selfCheckItems.length > 0;
            return (
              <li key={ticket.orderIndex} className="rounded-xl border border-border bg-surface">
                <div className="flex items-baseline gap-3 px-4 py-3">
                  <span className="font-mono text-xs tabular-nums text-fg-muted">{formatTicketNumber(ticket.orderIndex)}</span>
                  <span className="text-sm font-medium text-fg">{ticket.title}</span>
                </div>
                {(hasNotes || hasQuestions) && (
                  <div className="space-y-2 border-t border-border-subtle px-4 py-3">
                    {hasNotes && (
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-fg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg">
                          <ChevronDown aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-180" />
                          Шпаргалка
                        </summary>
                        <div className="mt-2 text-sm text-fg">
                          <MarkdownPreview content={ticket.notes} />
                        </div>
                      </details>
                    )}
                    {hasQuestions && (
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-fg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg">
                          <ChevronDown aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-180" />
                          Вопросы ({ticket.selfCheckItems.length})
                        </summary>
                        <ul className="mt-2 space-y-2">
                          {ticket.selfCheckItems.map((item) => (
                            <li key={item.id} className="rounded-lg border border-border-subtle bg-page px-3 py-2">
                              <p className="text-sm text-fg">{item.question}</p>
                              {item.answer && <p className="mt-1 text-sm text-fg-secondary">{item.answer}</p>}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
