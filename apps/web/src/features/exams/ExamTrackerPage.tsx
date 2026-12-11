import { calculateStudyPace, type ExamDto, type TicketDto, type TicketStatus } from '@tracker/shared';
import { Calendar, ChevronRight, Clock, Dices, LayoutGrid, List, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { type Ref, useEffect, useMemo, useRef, useState } from 'react';
import { ShareExamMenu } from './ShareExamMenu.js';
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
  onOpenTicket?: (ticketId: string) => void;
  onOpenRoulette?: () => void;
  rouletteButtonRef?: Ref<HTMLButtonElement>;
  onEditExam?: () => void;
  onDeleteExam?: () => void;
  onAddTickets?: () => void;
  onDeleteTicket?: (ticket: TicketDto) => void;
  shareToken?: string | null;
  sharePending?: boolean;
  shareError?: string | null;
  onEnableShare?: () => void;
  onDisableShare?: () => void;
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
  onOpenTicket,
  onOpenRoulette,
  rouletteButtonRef,
  onEditExam,
  onDeleteExam,
  onAddTickets,
  onDeleteTicket,
  shareToken = null,
  sharePending = false,
  shareError = null,
  onEnableShare,
  onDisableShare,
}: ExamTrackerPageProps) {
  const [filter, setFilter] = useState<TicketFilter>(initialFilter);
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const progress = useMemo(() => calculateProgress(tickets), [tickets]);
  const daysRemaining = useMemo(() => calculateDaysRemaining(exam.examDate), [exam.examDate]);
  const pace = calculateStudyPace({
    totalTickets: progress.totalTickets,
    doneTickets: progress.doneTickets,
    daysLeft: daysRemaining,
  });
  const paceLabel = progress.totalTickets === 0 ? 'Нет билетов'
    : pace.status === 'completed' ? 'Всё готово' : `~${pace.ticketsPerDay} бил./день`;
  const paceHint = progress.totalTickets === 0 ? 'Добавьте билеты, чтобы рассчитать темп подготовки.'
    : pace.status === 'completed' ? 'Все билеты экзамена готовы.'
    : pace.status === 'urgent' ? `Экзамен сегодня или уже прошёл: подготовьте оставшиеся ${pace.remainingTickets} бил.`
    : `Чтобы успеть к экзамену, готовьте по ${pace.ticketsPerDay} бил. в день.`;
  const statusCounts = useMemo(() => {
    const counts: Record<TicketFilter, number> = {
      all: tickets.length,
      not_started: 0,
      in_progress: 0,
      repeat: 0,
      done: 0,
    };
    for (const ticket of tickets) {
      counts[ticket.status] += 1;
    }
    return counts;
  }, [tickets]);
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-balance text-3xl font-bold tracking-tight text-fg">
          {exam.title}
        </h1>
        {(onEditExam || onDeleteExam || onEnableShare || onOpenRoulette) && (
          <div className="flex max-w-full flex-wrap items-center gap-2">
            {onOpenRoulette && (
              <button
                ref={rouletteButtonRef}
                type="button"
                onClick={onOpenRoulette}
                className="spring-btn inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
              >
                <Dices aria-hidden="true" className="size-3.5" />
                Рулетка билетов
              </button>
            )}
            {onEnableShare && onDisableShare && (
              <ShareExamMenu
                shareToken={shareToken}
                pending={sharePending}
                error={shareError}
                onEnable={onEnableShare}
                onDisable={onDisableShare}
              />
            )}
            {onEditExam && (
              <button
                type="button"
                onClick={onEditExam}
                aria-label={`Редактировать экзамен ${exam.title}`}
                className="spring-btn inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
              >
                <Pencil aria-hidden="true" className="size-3.5" />
                <span>Редактировать</span>
              </button>
            )}
            {onDeleteExam && (
              <button
                type="button"
                onClick={onDeleteExam}
                aria-label={`Удалить экзамен ${exam.title}`}
                className="spring-btn inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:border-danger-bd hover:bg-danger-bg hover:text-danger-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                <span>Удалить</span>
              </button>
            )}
          </div>
        )}
      </div>

      <section
        aria-label="Свойства экзамена"
        className="divide-y divide-border-subtle rounded-xl border border-border bg-surface"
      >
        <div className="grid grid-cols-[120px_1fr] items-center gap-4 px-4 py-3 text-sm sm:grid-cols-[160px_1fr]">
          <span className="flex items-center gap-2 text-xs font-medium text-fg-muted">
            <Calendar aria-hidden="true" className="size-3.5" />
            Дата сдачи
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-sm tabular-nums text-fg">{exam.examDate}</span>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-medium tabular-nums ${
                isUrgent
                  ? 'border-[var(--st-rep-bd)] bg-[var(--st-rep-bg)] text-[var(--st-rep-fg)]'
                  : 'border-border bg-surface-muted text-fg-secondary'
              }`}
            >
              <Clock aria-hidden="true" className="size-3" />
              {formatDaysLabel(daysRemaining)}
            </span>
            <span
              role="status"
              aria-label="Темп подготовки"
              aria-live="polite"
              title={paceHint}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${
                pace.status === 'urgent'
                  ? 'border-[var(--st-rep-bd)] bg-[var(--st-rep-bg)] text-[var(--st-rep-fg)]'
                  : pace.status === 'completed' && progress.totalTickets > 0
                    ? 'border-[var(--st-done-bd)] bg-[var(--st-done-bg)] text-[var(--st-done-fg)]'
                    : 'border-border bg-surface-muted text-fg-secondary'
              } ${pace.status !== 'completed' ? 'font-mono tabular-nums' : ''}`}
            >
              {paceLabel}
              {pace.status === 'urgent' && <span className="sr-only"> — экзамен сегодня или уже прошёл</span>}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-[120px_1fr] items-center gap-4 px-4 py-3 text-sm sm:grid-cols-[160px_1fr]">
          <span className="text-xs font-medium text-fg-muted">Готовность</span>
          <div className="flex items-center gap-3">
            <div
              role="progressbar"
              aria-valuenow={progress.progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Прогресс подготовки"
              className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted"
            >
              <div
                className="spring-bar h-full rounded-full bg-cta"
                style={{ width: `${progress.progressPercent}%` }}
              />
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-fg">
              {progress.progressPercent}%
            </span>
            <span className="font-mono text-xs tabular-nums text-fg-muted">
              {progress.doneTickets}/{progress.totalTickets}
            </span>
          </div>
        </div>
      </section>

      <section aria-label="Фильтры и поиск" className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Фильтр по статусу"
          className="inline-flex flex-wrap rounded-lg bg-surface-muted p-1"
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
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                  active
                    ? 'bg-surface text-fg shadow-xs'
                    : 'text-fg-secondary hover:text-fg'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-65">
                  {statusCounts[tab.value]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-muted"
            />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Поиск билетов"
              placeholder="Поиск (/)"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-44 rounded-lg border border-border bg-surface-elevated py-1.5 pl-8 pr-2.5 text-xs text-fg placeholder:text-fg-muted hover:border-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg sm:w-52"
            />
          </div>

          <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
            <button
              type="button"
              aria-label="Вид: список"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`rounded-md p-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                viewMode === 'list' ? 'bg-surface-muted text-fg' : 'text-fg-muted hover:text-fg'
              }`}
            >
              <List aria-hidden="true" className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Вид: сетка"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className={`rounded-md p-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                viewMode === 'grid' ? 'bg-surface-muted text-fg' : 'text-fg-muted hover:text-fg'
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
          className="rounded-lg border border-danger-bd bg-danger-bg px-3 py-2 text-xs text-danger-fg"
        >
          {updateError}
        </p>
      )}

      {visibleTickets.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-border bg-surface px-6 py-10 text-center text-sm text-fg-secondary">
          <p>
            {tickets.length === 0
              ? 'В этом экзамене пока нет билетов.'
              : 'По выбранному фильтру билетов не найдено.'}
          </p>
          {tickets.length > 0 && (filter !== 'all' || query.trim().length > 0) && (
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
              className="spring-btn rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              Сбросить фильтр
            </button>
          )}
        </div>
      ) : viewMode === 'list' ? (
        <ul className="divide-y divide-border-subtle rounded-xl border border-border bg-surface">
          {visibleTickets.map((ticket) => (
            <li
              key={ticket.id}
              className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-muted/50"
            >
              {onOpenTicket ? (
                <button
                  type="button"
                  onClick={() => onOpenTicket(ticket.id)}
                  className="flex min-w-0 flex-1 items-baseline gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
                >
                  <span className="shrink-0 font-mono text-xs tabular-nums text-fg-muted">
                    {formatTicketNumber(ticket.orderIndex)}
                  </span>
                  <span
                    className={`truncate text-sm ${
                      ticket.status === 'done'
                        ? 'text-fg-muted line-through'
                        : 'text-fg'
                    }`}
                  >
                    {ticket.title}
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="ml-auto size-3.5 shrink-0 self-center text-fg-muted opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </button>
              ) : (
                <div className="flex min-w-0 items-baseline gap-3">
                  <span className="shrink-0 font-mono text-xs tabular-nums text-fg-muted">
                    {formatTicketNumber(ticket.orderIndex)}
                  </span>
                  <span
                    className={`text-sm ${
                      ticket.status === 'done'
                        ? 'text-fg-muted line-through'
                        : 'text-fg'
                    }`}
                  >
                    {ticket.title}
                  </span>
                </div>
              )}
              <div className="flex shrink-0 items-center gap-1.5">
                <TicketStatusBadge
                  status={ticket.status}
                  disabled={isUpdatingTicketId === ticket.id}
                  onChange={(nextStatus) => onStatusChange(ticket.id, nextStatus)}
                />
                {onDeleteTicket && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onDeleteTicket(ticket);
                    }}
                    aria-label={`Удалить билет ${formatTicketNumber(ticket.orderIndex)}`}
                    title="Удалить билет"
                    className="rounded-md p-1 text-fg-muted transition-opacity hover:bg-danger-bg hover:text-danger-fg focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visibleTickets.map((ticket) => (
            <li
              key={ticket.id}
              onClick={onOpenTicket ? () => onOpenTicket(ticket.id) : undefined}
              className={`flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-surface-muted/50 ${
                onOpenTicket ? 'cursor-pointer' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-xs tabular-nums text-fg-muted">
                  {formatTicketNumber(ticket.orderIndex)}
                </span>
                <TicketStatusBadge
                  status={ticket.status}
                  disabled={isUpdatingTicketId === ticket.id}
                  onChange={(nextStatus) => onStatusChange(ticket.id, nextStatus)}
                />
              </div>
              {onOpenTicket ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenTicket(ticket.id);
                  }}
                  className={`text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                    ticket.status === 'done'
                      ? 'text-fg-muted line-through'
                      : 'text-fg'
                  }`}
                >
                  {ticket.title}
                </button>
              ) : (
                <p
                  className={`text-sm ${
                    ticket.status === 'done'
                      ? 'text-fg-muted line-through'
                      : 'text-fg'
                  }`}
                >
                  {ticket.title}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
