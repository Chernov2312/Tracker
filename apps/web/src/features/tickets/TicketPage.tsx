import {
  MAX_TICKET_NOTES_LENGTH,
  type SelfCheckItem,
  type TicketDetails,
  type TicketStatus,
  type UpdateTicketInput,
} from '@tracker/shared';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Pencil,
  Save,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { TICKET_STATUS_LIST } from '../exams/ticketStatusConfig.js';
import { MarkdownPreview } from './MarkdownPreview.js';
import { SelfCheckSection } from './SelfCheckSection.js';
import { resolveTicketHotkey } from './ticketHotkeys.js';

interface TicketPageProps {
  ticket: TicketDetails;
  totalTickets: number;
  hasPrev: boolean;
  hasNext: boolean;
  isSaving?: boolean;
  saveError?: string | null;
  onBack: () => void;
  onPrev: () => void;
  onNext: () => void;
  onUpdateTicket: (input: UpdateTicketInput) => Promise<unknown>;
  onMarkDoneAndNext: (input: UpdateTicketInput | null) => Promise<void>;
}

function formatTicketNumber(orderIndex: number): string {
  return `#${String(orderIndex).padStart(2, '0')}`;
}

export function TicketPage({
  ticket,
  totalTickets,
  hasPrev,
  hasNext,
  isSaving = false,
  saveError = null,
  onBack,
  onPrev,
  onNext,
  onUpdateTicket,
  onMarkDoneAndNext,
}: TicketPageProps) {
  const [notesMode, setNotesMode] = useState<'preview' | 'edit'>(() =>
    ticket.notes.trim() ? 'preview' : 'edit',
  );
  const [notesDraft, setNotesDraft] = useState(ticket.notes);

  useEffect(() => {
    setNotesDraft(ticket.notes);
  }, [ticket.notes]);

  const notesDirty = notesDraft !== ticket.notes;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        if (notesDirty && !isSaving) {
          event.preventDefault();
          void onUpdateTicket({ notes: notesDraft }).catch(() => {});
        }
        return;
      }

      const action = resolveTicketHotkey(event);
      if (!action) {
        return;
      }

      event.preventDefault();
      if (action.type === 'back') {
        onBack();
      } else if (action.type === 'status' && action.status !== ticket.status && !isSaving) {
        void onUpdateTicket({ status: action.status }).catch(() => {});
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [notesDirty, notesDraft, isSaving, onBack, onUpdateTicket, ticket.status]);

  function handleSaveNotes() {
    if (!notesDirty || isSaving) {
      return;
    }
    void onUpdateTicket({ notes: notesDraft }).catch(() => {});
  }

  function handleSwitchMode(nextMode: 'preview' | 'edit') {
    if (nextMode === 'preview' && notesDirty && !isSaving) {
      void onUpdateTicket({ notes: notesDraft }).catch(() => {});
    }
    setNotesMode(nextMode);
  }

  function handleStatusSelect(nextStatus: TicketStatus) {
    if (nextStatus === ticket.status || isSaving) {
      return;
    }
    void onUpdateTicket({ status: nextStatus }).catch(() => {});
  }

  function handleSaveSelfCheck(nextItems: SelfCheckItem[]) {
    return onUpdateTicket({ selfCheckItems: nextItems });
  }

  function handleMarkDoneAndNextClick() {
    if (isSaving) {
      return;
    }
    const payload: UpdateTicketInput = {};
    if (ticket.status !== 'done') {
      payload.status = 'done';
    }
    if (notesDirty) {
      payload.notes = notesDraft;
    }
    const hasChanges = Object.keys(payload).length > 0;
    void onMarkDoneAndNext(hasChanges ? payload : null).catch(() => {});
  }

  return (
    <div className="animate-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 font-medium text-fg-secondary hover:text-fg hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          Назад к списку
        </button>

        <div className="flex items-center gap-2">
          <span className="font-mono tabular-nums text-fg-muted">
            Билет {formatTicketNumber(ticket.orderIndex)} из {totalTickets}
          </span>
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={onPrev}
              aria-label="Предыдущий билет"
              className="spring-btn inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              <ChevronLeft aria-hidden="true" className="size-3.5" />
              <span className="hidden sm:inline">Пред.</span>
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={onNext}
              aria-label="Следующий билет"
              className="spring-btn inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              <span className="hidden sm:inline">След.</span>
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h1 className="text-balance text-2xl font-bold tracking-tight leading-snug text-fg">
          {ticket.title}
        </h1>

        <div role="group" aria-label="Статус билета" className="flex flex-wrap items-center gap-2">
          {TICKET_STATUS_LIST.map((item, idx) => {
            const active = ticket.status === item.value;
            return (
              <button
                key={item.value}
                type="button"
                disabled={isSaving}
                aria-pressed={active}
                onClick={() => handleStatusSelect(item.value)}
                className={`spring-btn inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                  active
                    ? item.badgeClass
                    : 'border-border bg-surface text-fg-secondary hover:bg-surface-muted hover:text-fg'
                }`}
              >
                <span className="font-mono text-[10px] opacity-60">{idx + 1}</span>
                <span aria-hidden="true" className={`size-1.5 rounded-full ${item.dotClass}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <span className="ml-auto hidden font-mono text-[11px] text-fg-muted sm:inline">
            Клавиши 1–4 · Esc назад
          </span>
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="rounded-lg border border-danger-bd bg-danger-bg px-3 py-2 text-xs text-danger-fg"
        >
          {saveError}
        </div>
      )}

      <section
        aria-label="Шпаргалка и заметки"
        className="rounded-xl border border-border bg-surface p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <BookOpen aria-hidden="true" className="size-4 text-fg-muted" />
            <h2>Шпаргалка / план ответа</h2>
          </div>

          <div className="flex items-center gap-2">
            <span aria-live="polite" className="text-xs text-fg-muted">
              {isSaving ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 aria-hidden="true" className="size-3 animate-spin" />
                  Сохраняем…
                </span>
              ) : notesDirty ? (
                'Есть несохранённые изменения'
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Check aria-hidden="true" className="size-3" />
                  Сохранено
                </span>
              )}
            </span>

            <div
              role="tablist"
              aria-label="Режим шпаргалки"
              className="inline-flex rounded-lg bg-surface-muted p-0.5 text-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={notesMode === 'edit'}
                onClick={() => handleSwitchMode('edit')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  notesMode === 'edit'
                    ? 'bg-surface text-fg shadow-xs'
                    : 'text-fg-secondary hover:text-fg'
                }`}
              >
                <Pencil aria-hidden="true" className="size-3" />
                Редактор
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={notesMode === 'preview'}
                onClick={() => handleSwitchMode('preview')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  notesMode === 'preview'
                    ? 'bg-surface text-fg shadow-xs'
                    : 'text-fg-secondary hover:text-fg'
                }`}
              >
                <Eye aria-hidden="true" className="size-3" />
                Просмотр
              </button>
            </div>
          </div>
        </div>

        {notesMode === 'edit' ? (
          <div className="space-y-2.5">
            <textarea
              aria-label="Текст шпаргалки в формате Markdown"
              rows={8}
              maxLength={MAX_TICKET_NOTES_LENGTH}
              placeholder={
                '## План ответа\n1. Основное определение\n2. Формулировка теоремы\n- Ключевой пример или формула'
              }
              value={notesDraft}
              onChange={(event) => setNotesDraft(event.target.value)}
              className="w-full resize-y rounded-lg border border-border bg-surface-elevated p-3.5 font-mono text-xs leading-relaxed text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono tabular-nums text-fg-muted">
                {notesDraft.length.toLocaleString('ru-RU')} /{' '}
                {MAX_TICKET_NOTES_LENGTH.toLocaleString('ru-RU')} символов · Markdown
              </span>
              <button
                type="button"
                disabled={!notesDirty || isSaving}
                onClick={handleSaveNotes}
                className="spring-btn inline-flex items-center gap-1.5 rounded-md bg-cta px-3 py-1.5 text-xs font-medium text-cta-fg hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
              >
                {isSaving ? (
                  <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                ) : (
                  <Save aria-hidden="true" className="size-3.5" />
                )}
                Сохранить шпаргалку
              </button>
            </div>
          </div>
        ) : (
          <div className="min-h-24 rounded-lg border border-border-subtle bg-page p-4">
            {notesDraft.trim() ? (
              <MarkdownPreview content={notesDraft} />
            ) : (
              <p className="text-xs text-fg-muted italic">
                Пока пусто. Переключитесь в «Редактор», чтобы написать шпаргалку в Markdown.
              </p>
            )}
          </div>
        )}
      </section>

      <SelfCheckSection
        items={ticket.selfCheckItems}
        isSaving={isSaving}
        onSaveItems={handleSaveSelfCheck}
      />

      <div className="flex items-center justify-end pt-2">
        <button
          type="button"
          disabled={isSaving}
          onClick={handleMarkDoneAndNextClick}
          className="spring-btn inline-flex items-center gap-2 rounded-lg bg-cta px-4 py-2.5 text-sm font-medium text-cta-fg hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
        >
          <span>
            {hasNext ? 'Отметить «Готов» и далее' : 'Отметить «Готов» и вернуться к списку'}
          </span>
          <ArrowRight aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}
