import type { ExamDto, TicketDto, TicketStatus } from '@tracker/shared';
import { Calendar, Clock, LayoutGrid, List, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TicketStatusBadge } from './TicketStatusBadge.js';
import { TICKET_STATUS_LIST } from './ticketStatusConfig.js';
import {
  calculateDaysRemaining,
  calculateProgress,
  filterTickets,
  type TicketFilter,
} from './trackerMetrics.js';

interface ExamTrackerPageProps {
  exam: ExamDto;
  tickets: TicketDto[];
  initialFilter?: TicketFilter;
  isUpdatingTicketId?: string | null;
  updateError?: string | null;
  onStatusChange: (ticketId: string, nextStatus: TicketStatus) => void;
  onDeleteExam?: () => void;
  onAddTickets?: () => void;
}

const FILTER_TABS: { value: TicketFilter; label: string }[] = [
  { value: 'all', label: 'Все' },
  ...TICKET_STATUS_LIST.map(({ value, label }) => ({ value, label })),
];

function formatTicketNumber(orderIndex: number): string {
  return `#${String(orderIndex).padStart(2, '0')}`;
}

function formatDaysLabel(daysRemaining: number): string {
  if (daysRemaining === 0) {
    return 'Сегодня / завершён';
  }
  return `Осталось ${daysRemaining} дн.`;
}

export function ExamTrackerPage({
  exam,
  tickets,
  initialFilter = 'all',
  isUpdatingTicketId = null,
  updateError = null,
  onStatusChange,
  onDeleteExam,
  onAddTickets,
}: ExamTrackerPageProps) {
  const [filter, setFilter] = useState<TicketFilter>(initialFilter);
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const progress = useMemo(() => calculateProgress(tickets), [tickets]);
  const daysRemaining = useMemo(() => calculateDaysRemaining(exam.examDate), [exam.examDate]);
  const visibleTickets = useMemo(
    () => filterTickets(tickets, filter, query),
    [tickets, filter, query],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const isUrgent = daysRemaining <= 5;

  return (
    <div className="animate-enter space-y-6">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-balance text-3xl font-bold tracking-tight text-zinc-950">
          {exam.title}
        </h1>
        {onDeleteExam && (
          <button
            type="button"
            onClick={onDeleteExam}
            aria-label={`Удалить экзамен ${exam.title}`}
            className="spring-btn inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
          >
            <Trash2 aria-hidden="true" className="size-3.5" />
            <span>Удалить</span>
          </button>
        )}
      </div>

      <section
        aria-label="Свойства экзамена"
        className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white"
      >
        <div className="grid grid-cols-[120px_1fr] items-center gap-4 px-4 py-3 text-sm sm:grid-cols-[160px_1fr]">
          <span className="flex items-center gap-2 text-xs font-medium text-zinc-500">
            <Calendar aria-hidden="true" className="size-3.5" />
            Дата сдачи
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-sm tabular-nums text-zinc-950">{exam.examDate}</span>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-medium tabular-nums ${
                isUrgent
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-zinc-200 bg-zinc-100 text-zinc-700'
              }`}
            >
              <Clock aria-hidden="true" className="size-3" />
              {formatDaysLabel(daysRemaining)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-[120px_1fr] items-center gap-4 px-4 py-3 text-sm sm:grid-cols-[160px_1fr]">
          <span className="text-xs font-medium text-zinc-500">Готовность</span>
          <div className="flex items-center gap-3">
            <div
              role="progressbar"
              aria-valuenow={progress.progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Прогресс подготовки"
              className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100"
            >
              <div
                className="spring-bar h-full rounded-full bg-zinc-900"
                style={{ width: `${progress.progressPercent}%` }}
              />
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-zinc-950">
              {progress.progressPercent}%
            </span>
            <span className="font-mono text-xs tabular-nums text-zinc-500">
              {progress.doneTickets}/{progress.totalTickets}
            </span>
          </div>
        </div>
      </section>

      <section aria-label="Фильтры и поиск" className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Фильтр по статусу"
          className="inline-flex flex-wrap rounded-lg bg-zinc-100 p-1"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                  active
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400"
            />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Поиск билетов"
              placeholder="Поиск (/)"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-44 rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-zinc-950 placeholder:text-zinc-400 hover:border-zinc-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 sm:w-52"
            />
          </div>

          <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5">
            <button
              type="button"
              aria-label="Вид: список"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`rounded-md p-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                viewMode === 'list' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-500 hover:text-zinc-950'
              }`}
            >
              <List aria-hidden="true" className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Вид: сетка"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className={`rounded-md p-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                viewMode === 'grid' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-500 hover:text-zinc-950'
              }`}
            >
              <LayoutGrid aria-hidden="true" className="size-3.5" />
            </button>
          </div>
          {onAddTickets && (
            <button
              type="button"
              onClick={onAddTickets}
              className="add-tickets-trigger spring-btn inline-flex items-center gap-1.5 rounded-lg border border-(--border) bg-(--surface) px-2.5 py-1.5 text-xs font-medium text-(--text-secondary) hover:bg-(--surface-muted) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--text)"
            >
              <Plus aria-hidden="true" className="size-3.5" />
              Добавить билеты
            </button>
          )}
        </div>
      </section>

      {updateError && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {updateError}
        </p>
      )}

      {visibleTickets.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 px-6 py-10 text-center text-sm text-zinc-500">
          {tickets.length === 0
            ? 'В этом экзамене пока нет билетов.'
            : 'По выбранному фильтру билетов не найдено.'}
        </div>
      ) : viewMode === 'list' ? (
        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
          {visibleTickets.map((ticket) => (
            <li
              key={ticket.id}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-zinc-50/70"
            >
              <div className="flex min-w-0 items-baseline gap-3">
                <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-400">
                  {formatTicketNumber(ticket.orderIndex)}
                </span>
                <span
                  className={`text-sm ${
                    ticket.status === 'done'
                      ? 'text-zinc-400 line-through'
                      : 'text-zinc-950'
                  }`}
                >
                  {ticket.title}
                </span>
              </div>
              <TicketStatusBadge
                status={ticket.status}
                disabled={isUpdatingTicketId === ticket.id}
                onChange={(nextStatus) => onStatusChange(ticket.id, nextStatus)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visibleTickets.map((ticket) => (
            <li
              key={ticket.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:bg-zinc-50/70"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-xs tabular-nums text-zinc-400">
                  {formatTicketNumber(ticket.orderIndex)}
                </span>
                <TicketStatusBadge
                  status={ticket.status}
                  disabled={isUpdatingTicketId === ticket.id}
                  onChange={(nextStatus) => onStatusChange(ticket.id, nextStatus)}
                />
              </div>
              <p
                className={`text-sm ${
                  ticket.status === 'done'
                    ? 'text-zinc-400 line-through'
                    : 'text-zinc-950'
                }`}
              >
                {ticket.title}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
