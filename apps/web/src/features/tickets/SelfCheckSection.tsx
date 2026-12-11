import { MAX_SELF_CHECK_ITEMS, type SelfCheckItem } from '@tracker/shared';
import {
  Check,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';

interface SelfCheckSectionProps {
  items: SelfCheckItem[];
  isSaving: boolean;
  onSaveItems: (nextItems: SelfCheckItem[]) => Promise<unknown>;
  aiDisabledReason?: string | null;
  isGeneratingAi?: boolean;
  onGenerateAi?: () => void;
}

function createItemId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-' + Math.random().toString(16).slice(2, 14).padEnd(12, '0');
}

export function SelfCheckSection({
  items,
  isSaving,
  onSaveItems,
  aiDisabledReason = null,
  isGeneratingAi = false,
  onGenerateAi,
}: SelfCheckSectionProps) {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQuestion, setEditQuestion] = useState('');
  const [editAnswer, setEditAnswer] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const canAddMore = items.length < MAX_SELF_CHECK_ITEMS;

  function toggleItem(id: string) {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedQuestion = newQuestion.trim();
    if (!trimmedQuestion) {
      setAddError('Введите текст вопроса.');
      return;
    }
    if (trimmedQuestion.length > 500) {
      setAddError('Вопрос не должен превышать 500 символов.');
      return;
    }
    if (newAnswer.length > 2000) {
      setAddError('Ответ не должен превышать 2000 символов.');
      return;
    }

    const nextItem: SelfCheckItem = {
      id: createItemId(),
      question: trimmedQuestion,
      answer: newAnswer.trim(),
    };

    try {
      await onSaveItems([...items, nextItem]);
      setNewQuestion('');
      setNewAnswer('');
      setAddError(null);
      setAdding(false);
    } catch {
      // Keep user input intact; error banner is shown by TicketPage.
    }
  }

  function startEdit(item: SelfCheckItem) {
    setEditingId(item.id);
    setEditQuestion(item.question);
    setEditAnswer(item.answer);
    setEditError(null);
    setAdding(false);
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const trimmedQuestion = editQuestion.trim();
    if (!trimmedQuestion) {
      setEditError('Введите текст вопроса.');
      return;
    }
    if (trimmedQuestion.length > 500) {
      setEditError('Вопрос не должен превышать 500 символов.');
      return;
    }
    if (editAnswer.length > 2000) {
      setEditError('Ответ не должен превышать 2000 символов.');
      return;
    }

    const nextItems = items.map((item) =>
      item.id === id
        ? { ...item, question: trimmedQuestion, answer: editAnswer.trim() }
        : item,
    );
    try {
      await onSaveItems(nextItems);
      setEditingId(null);
      setEditError(null);
    } catch {
      // Keep edit form intact; error banner is shown by TicketPage.
    }
  }

  async function handleDelete(id: string) {
    try {
      await onSaveItems(items.filter((item) => item.id !== id));
      if (editingId === id) {
        setEditingId(null);
      }
    } catch {
      // Error banner is shown by TicketPage.
    }
  }

  return (
    <section
      aria-label="Самопроверка"
      className="rounded-xl border border-border bg-surface p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <HelpCircle aria-hidden="true" className="size-4 text-fg-muted" />
          <h2>Самопроверка</h2>
          <span className="font-mono text-xs font-normal tabular-nums text-fg-muted">
            {items.length}/{MAX_SELF_CHECK_ITEMS}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onGenerateAi && (
            <button
              type="button"
              disabled={isSaving || isGeneratingAi || !canAddMore || Boolean(aiDisabledReason)}
              title={
                !canAddMore
                  ? `Достигнут лимит (${MAX_SELF_CHECK_ITEMS} вопросов)`
                  : (aiDisabledReason ?? 'Сгенерировать 3–5 вопросов самопроверки через AI')
              }
              onClick={onGenerateAi}
              className="spring-btn inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-elevated px-2.5 py-1 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              {isGeneratingAi ? (
                <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
              ) : (
                <Sparkles aria-hidden="true" className="size-3.5 text-[var(--st-rep-dot)]" />
              )}
              <span>{isGeneratingAi ? 'Генерируем…' : 'Сгенерировать вопросы'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={isSaving || isGeneratingAi || !canAddMore}
            onClick={() => {
              setAdding((prev) => !prev);
              setEditingId(null);
              setAddError(null);
            }}
            className="spring-btn inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-elevated px-2.5 py-1 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          >
            <Plus aria-hidden="true" className="size-3.5" />
            Добавить вопрос
          </button>
        </div>
      </div>

      {adding && (
        <form
          onSubmit={handleAddSubmit}
          className="animate-enter space-y-3 rounded-lg border border-border-subtle bg-page p-3.5"
        >
          <div>
            <label htmlFor="new-self-check-question" className="block text-xs font-medium text-fg">
              Вопрос
            </label>
            <input
              id="new-self-check-question"
              type="text"
              maxLength={500}
              placeholder="Например: Сформулируйте критерий Коши сходимости последовательности"
              value={newQuestion}
              onChange={(event) => {
                setNewQuestion(event.target.value);
                if (addError) setAddError(null);
              }}
              className="mt-1 w-full rounded-lg border border-border bg-surface-elevated px-3 py-1.5 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            />
          </div>

          <div>
            <label htmlFor="new-self-check-answer" className="block text-xs font-medium text-fg">
              Скрытый ответ
            </label>
            <textarea
              id="new-self-check-answer"
              rows={3}
              maxLength={2000}
              placeholder="Краткий ответ, формула или ключевая идея для самопроверки…"
              value={newAnswer}
              onChange={(event) => {
                setNewAnswer(event.target.value);
                if (addError) setAddError(null);
              }}
              className="mt-1 w-full resize-y rounded-lg border border-border bg-surface-elevated px-3 py-1.5 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            />
          </div>

          {addError && (
            <p role="alert" className="text-xs text-danger-fg">
              {addError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setAddError(null);
              }}
              className="spring-btn rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="spring-btn inline-flex items-center gap-1.5 rounded-md bg-cta px-3 py-1.5 text-xs font-medium text-cta-fg hover:bg-cta-hover disabled:opacity-60"
            >
              {isSaving && <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />}
              Сохранить вопрос
            </button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-fg-muted italic">
          Вопросов пока нет — добавьте контрольные вопросы, чтобы проверять себя перед экзаменом.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const isOpen = Boolean(openIds[item.id]);
            const isEditing = editingId === item.id;

            if (isEditing) {
              return (
                <form
                  key={item.id}
                  onSubmit={(event) => handleEditSubmit(event, item.id)}
                  className="space-y-2.5 rounded-lg border border-border bg-page p-3.5"
                >
                  <div>
                    <label
                      htmlFor={`edit-question-${item.id}`}
                      className="block text-xs font-medium text-fg"
                    >
                      Вопрос
                    </label>
                    <input
                      id={`edit-question-${item.id}`}
                      type="text"
                      maxLength={500}
                      value={editQuestion}
                      onChange={(event) => {
                        setEditQuestion(event.target.value);
                        if (editError) setEditError(null);
                      }}
                      className="mt-1 w-full rounded-lg border border-border bg-surface-elevated px-3 py-1.5 text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`edit-answer-${item.id}`}
                      className="block text-xs font-medium text-fg"
                    >
                      Скрытый ответ
                    </label>
                    <textarea
                      id={`edit-answer-${item.id}`}
                      rows={3}
                      maxLength={2000}
                      value={editAnswer}
                      onChange={(event) => {
                        setEditAnswer(event.target.value);
                        if (editError) setEditError(null);
                      }}
                      className="mt-1 w-full resize-y rounded-lg border border-border bg-surface-elevated px-3 py-1.5 text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
                    />
                  </div>
                  {editError && (
                    <p role="alert" className="text-xs text-danger-fg">
                      {editError}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditError(null);
                      }}
                      className="spring-btn inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg"
                    >
                      <X aria-hidden="true" className="size-3" />
                      Отмена
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="spring-btn inline-flex items-center gap-1 rounded-md bg-cta px-2.5 py-1 text-xs font-medium text-cta-fg hover:bg-cta-hover disabled:opacity-60"
                    >
                      <Check aria-hidden="true" className="size-3" />
                      Сохранить
                    </button>
                  </div>
                </form>
              );
            }

            return (
              <div
                key={item.id}
                className="overflow-hidden rounded-lg border border-border-subtle bg-page"
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleItem(item.id)}
                    className="flex flex-1 items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm font-medium text-fg transition-colors hover:bg-surface-muted/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg"
                  >
                    <span>{item.question}</span>
                    {isOpen ? (
                      <ChevronUp aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                    ) : (
                      <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                    )}
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5 pr-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => startEdit(item)}
                      aria-label={`Редактировать вопрос: ${item.question}`}
                      className="rounded-md p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg disabled:opacity-50"
                    >
                      <Pencil aria-hidden="true" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Удалить вопрос: ${item.question}`}
                      className="rounded-md p-1.5 text-fg-muted hover:bg-danger-bg hover:text-danger-fg disabled:opacity-50"
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                </div>
                {isOpen && (
                  <div className="border-t border-border-subtle px-3.5 py-2.5 text-xs leading-relaxed text-fg-secondary whitespace-pre-line">
                    {item.answer || (
                      <span className="text-fg-muted italic">Ответ пока не заполнен.</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
