import {
  type AiStatusResponse,
  MAX_TICKET_NOTES_LENGTH,
  type SelfCheckItem,
  type TicketDetails,
  type TicketStatus,
  type UpdateTicketInput,
} from '@tracker/shared';
import {
  AlertCircle,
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
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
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
  aiStatus?: AiStatusResponse | null;
  aiStatusError?: string | null;
  aiError?: string | null;
  isGeneratingNotes?: boolean;
  isGeneratingQuestions?: boolean;
  hotkeysDisabled?: boolean;
  onBack: () => void;
  onPrev: () => void;
  onNext: () => void;
  onUpdateTicket: (input: UpdateTicketInput) => Promise<unknown>;
  onMarkDoneAndNext: (input: UpdateTicketInput | null) => Promise<void>;
  onDeleteTicket?: () => void;
  onGenerateAiNotes?: (mode: 'replace' | 'append') => void;
  onGenerateAiQuestions?: () => void;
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
  aiStatus = null,
  aiStatusError = null,
  aiError = null,
  isGeneratingNotes = false,
  isGeneratingQuestions = false,
  hotkeysDisabled = false,
  onBack,
  onPrev,
  onNext,
  onUpdateTicket,
  onMarkDoneAndNext,
  onDeleteTicket,
  onGenerateAiNotes,
  onGenerateAiQuestions,
}: TicketPageProps) {
  const [notesMode, setNotesMode] = useState<'preview' | 'edit'>(() =>
    ticket.notes.trim() ? 'preview' : 'edit',
  );
  const [notesDraft, setNotesDraft] = useState(ticket.notes);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(ticket.title);
  const [titleError, setTitleError] = useState<string | null>(null);

  useEffect(() => {
    setNotesDraft(ticket.notes);
  }, [ticket.notes]);

  useEffect(() => {
    setTitleDraft(ticket.title);
  }, [ticket.title]);

  const notesDirty = notesDraft !== ticket.notes;
  const isBusy = isSaving || isGeneratingNotes || isGeneratingQuestions;

  const aiDisabledReason = aiStatusError
    ? 'AI-статус недоступен'
    : !aiStatus
      ? 'Проверяем доступность AI…'
      : !aiStatus.enabled
        ? 'AI-помощник отключён на сервере'
        : aiStatus.remainingToday <= 0
          ? `Дневной лимит AI-запросов исчерпан (0/${aiStatus.dailyLimit})`
          : null;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (hotkeysDisabled || (typeof document !== 'undefined' && document.querySelector('[role="dialog"]'))) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        if (notesDirty && !isBusy) {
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
      } else if (action.type === 'status' && action.status !== ticket.status && !isBusy) {
        void onUpdateTicket({ status: action.status }).catch(() => {});
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hotkeysDisabled, notesDirty, notesDraft, isBusy, onBack, onUpdateTicket, ticket.status]);

  function handleSaveNotes() {
    if (!notesDirty || isBusy) {
      return;
    }
    void onUpdateTicket({ notes: notesDraft }).catch(() => {});
  }

  function handleSwitchMode(nextMode: 'preview' | 'edit') {
    if (nextMode === 'preview' && notesDirty && !isBusy) {
      void onUpdateTicket({ notes: notesDraft }).catch(() => {});
    }
    setNotesMode(nextMode);
  }

  function handleStatusSelect(nextStatus: TicketStatus) {
    if (nextStatus === ticket.status || isBusy) {
      return;
    }
    void onUpdateTicket({ status: nextStatus }).catch(() => {});
  }

  function handleSaveSelfCheck(nextItems: SelfCheckItem[]) {
    return onUpdateTicket({ selfCheckItems: nextItems });
  }

  async function handleGenerateAiNotesClick() {
    if (!onGenerateAiNotes || isBusy || aiDisabledReason) {
      return;
    }
    const hasExistingNotes = notesDraft.trim().length > 0;
    if (notesDirty) {
      try {
        await onUpdateTicket({ notes: notesDraft });
      } catch {
        return;
      }
    }
    onGenerateAiNotes(hasExistingNotes ? 'append' : 'replace');
  }

  function handleMarkDoneAndNextClick() {
    if (isBusy) {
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

  async function handleTitleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleError('Название билета не может быть пустым.');
      return;
    }
    if (trimmed === ticket.title) {
      setEditingTitle(false);
      setTitleError(null);
      return;
    }

    try {
      await onUpdateTicket({ title: trimmed });
      setEditingTitle(false);
      setTitleError(null);
    } catch {
      // Keep title draft open so user does not lose input on error.
    }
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
          {onDeleteTicket && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onDeleteTicket}
              aria-label={`Удалить билет ${formatTicketNumber(ticket.orderIndex)}`}
              title="Удалить билет"
              className="spring-btn inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-fg-secondary hover:border-danger-bd hover:bg-danger-bg hover:text-danger-fg disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {editingTitle ? (
          <form onSubmit={handleTitleSubmit} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Название билета"
                type="text"
                value={titleDraft}
                onChange={(event) => {
                  setTitleDraft(event.target.value);
                  if (titleError) setTitleError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.stopPropagation();
                    setTitleDraft(ticket.title);
                    setTitleError(null);
                    setEditingTitle(false);
                  }
                }}
                className="min-w-0 flex-1 rounded-lg border border-border bg-surface-elevated px-3 py-2 text-lg font-bold tracking-tight text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
              />
              <button
                type="submit"
                disabled={isSaving}
                className="spring-btn inline-flex items-center gap-1 rounded-lg bg-cta px-3 py-2 text-xs font-medium text-cta-fg hover:bg-cta-hover disabled:opacity-60"
              >
                <Check aria-hidden="true" className="size-3.5" />
                Сохранить
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  setTitleDraft(ticket.title);
                  setTitleError(null);
                  setEditingTitle(false);
                }}
                className="spring-btn inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg"
              >
                <X aria-hidden="true" className="size-3.5" />
                Отмена
              </button>
            </div>
            {titleError && (
              <p role="alert" className="text-xs text-danger-fg">
                {titleError}
              </p>
            )}
          </form>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-balance text-2xl font-bold tracking-tight leading-snug text-fg">
              {ticket.title}
            </h1>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setTitleDraft(ticket.title);
                setTitleError(null);
                setEditingTitle(true);
              }}
              aria-label="Редактировать название билета"
              title="Редактировать название"
              className="spring-btn mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              <Pencil aria-hidden="true" className="size-3.5" />
              <span className="hidden sm:inline">Изменить</span>
            </button>
          </div>
        )}

        <div role="group" aria-label="Статус билета" className="flex flex-wrap items-center gap-2">
          {TICKET_STATUS_LIST.map((item, idx) => {
            const active = ticket.status === item.value;
            return (
              <button
                key={item.value}
                type="button"
                disabled={isBusy}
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
          className="flex items-start gap-2 rounded-lg border border-danger-bd bg-danger-bg px-3 py-2 text-xs text-danger-fg"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {aiError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[var(--st-rep-bd)] bg-[var(--st-rep-bg)] px-3 py-2 text-xs text-[var(--st-rep-fg)]"
        >
          <Sparkles aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {(onGenerateAiNotes || onGenerateAiQuestions) && aiStatus && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 text-fg-secondary">
            <Sparkles aria-hidden="true" className="size-3.5 text-[var(--st-rep-dot)]" />
            {aiStatus.enabled ? (
              aiStatus.remainingToday > 0 ? (
                <span>AI-помощник готов к генерации шпаргалок и вопросов</span>
              ) : (
                <span>Дневной лимит AI-запросов исчерпан — попробуйте снова завтра</span>
              )
            ) : (
              <span>AI-помощник сейчас отключён на сервере (работают ручные заметки и вопросы)</span>
            )}
          </div>
          {aiStatus.enabled && (
            <span className="font-mono text-[11px] tabular-nums text-fg-muted">
              Осталось сегодня: {aiStatus.remainingToday}/{aiStatus.dailyLimit}
            </span>
          )}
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

          <div className="flex flex-wrap items-center gap-2">
            {onGenerateAiNotes && (
              <button
                type="button"
                disabled={isBusy || Boolean(aiDisabledReason)}
                title={
                  aiDisabledReason ??
                  (notesDraft.trim()
                    ? 'Дополнить текущую шпаргалку через AI без перезаписи'
                    : 'Сгенерировать структурированную шпаргалку через AI')
                }
                onClick={() => void handleGenerateAiNotesClick()}
                className="spring-btn inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-elevated px-2.5 py-1 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
              >
                {isGeneratingNotes ? (
                  <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                ) : (
                  <Sparkles aria-hidden="true" className="size-3.5 text-[var(--st-rep-dot)]" />
                )}
                <span>
                  {isGeneratingNotes
                    ? 'Генерируем…'
                    : notesDraft.trim()
                      ? 'Дополнить AI'
                      : 'Сгенерировать шпаргалку'}
                </span>
              </button>
            )}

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
                disabled={!notesDirty || isBusy}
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
        isSaving={isBusy}
        onSaveItems={handleSaveSelfCheck}
        aiDisabledReason={aiDisabledReason}
        isGeneratingAi={isGeneratingQuestions}
        onGenerateAi={onGenerateAiQuestions}
      />

      <div className="flex items-center justify-end pt-2">
        <button
          type="button"
          disabled={isBusy}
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
