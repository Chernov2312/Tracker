import { useQuery } from '@tanstack/react-query';
import type { TicketDto } from '@tracker/shared';
import { useState } from 'react';
import { fetchTicketDetails } from '../exams/examsApi.js';
import { MarkdownPreview } from '../tickets/MarkdownPreview.js';

interface RouletteTicketCardProps {
  ticket: TicketDto;
  accessToken: string | null;
  savedRating?: 'done' | 'repeat';
  busy: boolean;
  saving: boolean;
  error?: string;
  onRate: (status: 'done' | 'repeat') => void;
}

export function RouletteTicketCard({ ticket, accessToken, savedRating, busy, saving, error, onRate }: RouletteTicketCardProps) {
  const [peek, setPeek] = useState(false);
  const details = useQuery({
    queryKey: ['ticket', ticket.id, accessToken],
    enabled: peek,
    retry: false,
    queryFn: ({ signal }) => fetchTicketDetails(ticket.id, accessToken, signal),
  });
  const button = 'spring-btn rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';
  return (
    <article aria-labelledby={`roulette-ticket-${ticket.id}`} className="space-y-4 rounded-xl border border-border bg-surface p-5">
      <p className="font-mono text-xs tabular-nums text-fg-secondary">Выпал #{String(ticket.orderIndex).padStart(2, '0')}</p>
      <h2 id={`roulette-ticket-${ticket.id}`} className="wrap-anywhere text-lg font-semibold leading-snug text-fg">{ticket.title}</h2>
      <button type="button" aria-expanded={peek} aria-controls={`roulette-material-${ticket.id}`} onClick={() => setPeek(value => !value)} className="rounded-sm text-sm text-fg-secondary underline underline-offset-4 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg">
        {peek ? 'Скрыть' : 'Подсмотреть'}
      </button>
      {peek && (
        <div id={`roulette-material-${ticket.id}`} className="space-y-4 rounded-lg border border-border-subtle bg-page p-4">
          {details.isError ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-danger-fg">{details.error.message}</p>
              <button type="button" onClick={() => void details.refetch()} disabled={details.isFetching} className={`${button} border-border text-fg-secondary hover:bg-surface-muted`}>Повторить загрузку</button>
            </div>
          ) : !details.data ? <p role="status" className="text-sm text-fg-secondary">Загружаем материалы…</p> : (
            <>
              {details.data.notes ? <MarkdownPreview content={details.data.notes} /> : <p className="text-sm text-fg-secondary">Шпаргалка пока не заполнена.</p>}
              {details.data.selfCheckItems.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-fg">Самопроверка</h3>
                  {details.data.selfCheckItems.map(item => (
                    <details key={item.id} className="rounded-lg border border-border p-3 text-sm text-fg-secondary">
                      <summary className="cursor-pointer wrap-anywhere font-medium text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg">{item.question}</summary>
                      <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{item.answer || 'Ответ пока не заполнен.'}</p>
                    </details>
                  ))}
                </div>
              ) : <p className="text-sm text-fg-secondary">Вопросов самопроверки пока нет.</p>}
            </>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger-fg">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-4">
        {saving && <span role="status" className="mr-auto text-xs text-fg-secondary">Сохраняем оценку…</span>}
        {savedRating && <span role="status" className="mr-auto text-xs text-fg-secondary">Оценка сохранена: {savedRating === 'done' ? 'Готов' : 'Повторить'}</span>}
        <div className="flex gap-2">
          <button type="button" disabled={busy || Boolean(savedRating)} onClick={() => onRate('repeat')} className={`${button} border-[var(--st-rep-bd)] bg-[var(--st-rep-bg)] text-[var(--st-rep-fg)] hover:brightness-95`}>Повторить</button>
          <button type="button" disabled={busy || Boolean(savedRating)} onClick={() => onRate('done')} className={`${button} border-[var(--st-done-bd)] bg-[var(--st-done-bg)] text-[var(--st-done-fg)] hover:brightness-95`}>Готов</button>
        </div>
      </div>
    </article>
  );
}
