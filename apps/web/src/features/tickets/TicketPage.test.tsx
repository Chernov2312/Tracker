// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { TicketDetails } from '@tracker/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isTicketDetails, mapAiErrorMessage, parseUpdatedTicketPayload } from '../exams/examsApi.js';
import { isEditableTarget, resolveTicketHotkey } from './ticketHotkeys.js';
import { TicketPage } from './TicketPage.js';

afterEach(() => cleanup());

const sampleTicket: TicketDetails = {
  id: '22222222-2222-4222-8222-222222222222',
  examId: '11111111-1111-4111-8111-111111111111',
  orderIndex: 4,
  title: 'Критерий Коши сходимости числовой последовательности',
  status: 'in_progress',
  updatedAt: '2026-12-10T05:00:00.000Z',
  notes: '## Определение\nПоследовательность фундаментальна.',
  selfCheckItems: [
    {
      id: '33333333-3333-4333-8333-333333333333',
      question: 'Что такое фундаментальная последовательность?',
      answer: 'Для любого eps > 0 найдётся N.',
    },
  ],
};

describe('ticketHotkeys', () => {
  it('maps digits 1-4 to ticket statuses and Escape to back', () => {
    expect(resolveTicketHotkey({ key: '1' })).toEqual({ type: 'status', status: 'not_started' });
    expect(resolveTicketHotkey({ key: '2' })).toEqual({ type: 'status', status: 'in_progress' });
    expect(resolveTicketHotkey({ key: '3' })).toEqual({ type: 'status', status: 'repeat' });
    expect(resolveTicketHotkey({ key: '4' })).toEqual({ type: 'status', status: 'done' });
    expect(resolveTicketHotkey({ key: 'Escape' })).toEqual({ type: 'back' });
    expect(resolveTicketHotkey({ key: '5' })).toBeNull();
  });

  it('ignores hotkeys when focus is inside an editable element or modifier is held', () => {
    expect(isEditableTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget({ isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false);

    expect(
      resolveTicketHotkey({
        key: '1',
        target: { tagName: 'TEXTAREA' } as unknown as EventTarget,
      }),
    ).toBeNull();
    expect(resolveTicketHotkey({ key: '4', ctrlKey: true })).toBeNull();
  });
});

describe('TicketPage', () => {
  it('renders navigation, status buttons, markdown notes, self-check items, and flow CTA', () => {
    const html = renderToStaticMarkup(
      <TicketPage
        ticket={sampleTicket}
        totalTickets={12}
        hasPrev={true}
        hasNext={true}
        onBack={() => {}}
        onPrev={() => {}}
        onNext={() => {}}
        onUpdateTicket={async () => {}}
        onMarkDoneAndNext={async () => {}}
      />,
    );

    expect(html).toContain('Назад к списку');
    expect(html).toContain('Билет #04 из 12');
    expect(html).toContain('Критерий Коши сходимости числовой последовательности');
    expect(html).toContain('Шпаргалка / план ответа');
    expect(html).toContain('Определение');
    expect(html).toContain('Самопроверка');
    expect(html).toContain('Что такое фундаментальная последовательность?');
    expect(html).toContain('Отметить «Готов» и далее');
  });

  it('accepts both TicketDto (status-only PATCH) and full TicketDetails responses', () => {
    const statusOnly = parseUpdatedTicketPayload({
      ticket: {
        id: sampleTicket.id,
        examId: sampleTicket.examId,
        orderIndex: sampleTicket.orderIndex,
        title: sampleTicket.title,
        status: 'done',
        updatedAt: sampleTicket.updatedAt,
      },
    });
    expect(statusOnly.status).toBe('done');
    expect(isTicketDetails(statusOnly)).toBe(false);

    const fullDetails = parseUpdatedTicketPayload({ ticket: sampleTicket });
    expect(isTicketDetails(fullDetails)).toBe(true);
  });

  it('renders AI controls with remaining quota and handles disabled AI state gracefully', () => {
    const enabledHtml = renderToStaticMarkup(
      <TicketPage
        ticket={sampleTicket}
        totalTickets={12}
        hasPrev={true}
        hasNext={true}
        aiStatus={{ enabled: true, provider: 'mock', remainingToday: 14, dailyLimit: 20 }}
        onBack={() => {}}
        onPrev={() => {}}
        onNext={() => {}}
        onUpdateTicket={async () => {}}
        onMarkDoneAndNext={async () => {}}
        onDeleteTicket={() => {}}
        onGenerateAiNotes={() => {}}
        onGenerateAiQuestions={() => {}}
      />,
    );

    expect(enabledHtml).toContain('Дополнить AI');
    expect(enabledHtml).toContain('Сгенерировать вопросы');
    expect(enabledHtml).toContain('Осталось сегодня: 14/20');
    expect(enabledHtml).toContain('Редактировать название билета');
    expect(enabledHtml).toContain('Удалить билет #04');

    const emptyNotesHtml = renderToStaticMarkup(
      <TicketPage
        ticket={{ ...sampleTicket, notes: '' }}
        totalTickets={12}
        hasPrev={true}
        hasNext={true}
        aiStatus={{ enabled: true, provider: 'mock', remainingToday: 14, dailyLimit: 20 }}
        onBack={() => {}}
        onPrev={() => {}}
        onNext={() => {}}
        onUpdateTicket={async () => {}}
        onMarkDoneAndNext={async () => {}}
        onGenerateAiNotes={() => {}}
      />,
    );
    expect(emptyNotesHtml).toContain('Сгенерировать шпаргалку');

    const disabledHtml = renderToStaticMarkup(
      <TicketPage
        ticket={sampleTicket}
        totalTickets={12}
        hasPrev={true}
        hasNext={true}
        aiStatus={{ enabled: false, provider: 'disabled', remainingToday: 0, dailyLimit: 20 }}
        onBack={() => {}}
        onPrev={() => {}}
        onNext={() => {}}
        onUpdateTicket={async () => {}}
        onMarkDoneAndNext={async () => {}}
        onGenerateAiNotes={() => {}}
        onGenerateAiQuestions={() => {}}
      />,
    );

    expect(disabledHtml).toContain('AI-помощник сейчас отключён на сервере');
  });

  it('maps AI error statuses to user-friendly messages', () => {
    expect(mapAiErrorMessage(503, 'AI_DISABLED')).toContain('отключён');
    expect(mapAiErrorMessage(429, 'AI_RATE_LIMITED')).toContain('лимит');
    expect(mapAiErrorMessage(502, 'AI_UPSTREAM_ERROR')).toContain('временно не отвечает');
  });

  it('supports editing title, notes, hotkeys, AI triggers, and marking done', async () => {
    const onBack = vi.fn();
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const onUpdateTicket = vi.fn().mockResolvedValue(undefined);
    const onMarkDoneAndNext = vi.fn().mockResolvedValue(undefined);
    const onDeleteTicket = vi.fn();
    const onGenerateAiNotes = vi.fn();
    const onGenerateAiQuestions = vi.fn();

    render(
      <TicketPage
        ticket={sampleTicket}
        totalTickets={12}
        hasPrev={true}
        hasNext={true}
        aiStatus={{ enabled: true, provider: 'mock', remainingToday: 10, dailyLimit: 20 }}
        onBack={onBack}
        onPrev={onPrev}
        onNext={onNext}
        onUpdateTicket={onUpdateTicket}
        onMarkDoneAndNext={onMarkDoneAndNext}
        onDeleteTicket={onDeleteTicket}
        onGenerateAiNotes={onGenerateAiNotes}
        onGenerateAiQuestions={onGenerateAiQuestions}
      />,
    );

    // Edit title: validation + save
    fireEvent.click(screen.getByRole('button', { name: 'Редактировать название билета' }));
    const titleInput = screen.getByLabelText('Название билета');
    fireEvent.change(titleInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.change(titleInput, { target: { value: '  Новый заголовок  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(onUpdateTicket).toHaveBeenCalledWith({ title: 'Новый заголовок' }));

    // AI buttons (while notes are clean)
    fireEvent.click(screen.getByRole('button', { name: /Дополнить AI/ }));
    expect(onGenerateAiNotes).toHaveBeenCalledWith('append');
    fireEvent.click(screen.getByRole('button', { name: /Сгенерировать вопросы/ }));
    expect(onGenerateAiQuestions).toHaveBeenCalledOnce();

    // Notes: switch to edit mode and save
    fireEvent.click(screen.getByRole('tab', { name: /Редактор/ }));
    const notesArea = screen.getByLabelText('Текст шпаргалки в формате Markdown');
    fireEvent.change(notesArea, { target: { value: '## Новый конспект' } });
    fireEvent.click(screen.getByRole('button', { name: /Сохранить шпаргалку/ }));
    await waitFor(() => expect(onUpdateTicket).toHaveBeenCalledWith({ notes: '## Новый конспект' }));

    // Flow CTA + navigation + hotkeys

    fireEvent.click(screen.getByRole('button', { name: 'Предыдущий билет' }));
    expect(onPrev).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Следующий билет' }));
    expect(onNext).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Удалить билет #04' }));
    expect(onDeleteTicket).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: /Отметить «Готов» и далее/ }));
    await waitFor(() => expect(onMarkDoneAndNext).toHaveBeenCalledOnce());

    fireEvent.keyDown(window, { key: '4' });
    await waitFor(() => expect(onUpdateTicket).toHaveBeenCalledWith({ status: 'done' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('supports adding, toggling, editing, and deleting self-check items', async () => {
    const onUpdateTicket = vi.fn().mockResolvedValue(undefined);
    render(
      <TicketPage
        ticket={sampleTicket}
        totalTickets={12}
        hasPrev={false}
        hasNext={false}
        onBack={() => {}}
        onPrev={() => {}}
        onNext={() => {}}
        onUpdateTicket={onUpdateTicket}
        onMarkDoneAndNext={async () => {}}
      />,
    );

    // Toggle existing item answer
    fireEvent.click(screen.getByRole('button', { name: 'Что такое фундаментальная последовательность?' }));
    expect(screen.getByText('Для любого eps > 0 найдётся N.')).toBeTruthy();

    // Add a new item (with empty validation first)
    fireEvent.click(screen.getByRole('button', { name: /Добавить вопрос/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить вопрос' }));
    expect(screen.getByRole('alert').textContent).toContain('Введите текст вопроса');

    fireEvent.change(screen.getByPlaceholderText(/Сформулируйте критерий Коши/), {
      target: { value: 'Новый вопрос?' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Краткий ответ/), {
      target: { value: 'Краткий ответ.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить вопрос' }));
    await waitFor(() => expect(onUpdateTicket).toHaveBeenCalledWith(
      expect.objectContaining({
        selfCheckItems: expect.arrayContaining([
          expect.objectContaining({ question: 'Новый вопрос?', answer: 'Краткий ответ.' }),
        ]),
      }),
    ));

    // Edit existing item
    fireEvent.click(screen.getByRole('button', { name: /Редактировать вопрос:/ }));
    const editInputs = screen.getAllByDisplayValue('Что такое фундаментальная последовательность?');
    fireEvent.change(editInputs[0]!, { target: { value: 'Обновлённый вопрос?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(onUpdateTicket).toHaveBeenCalledWith(
      expect.objectContaining({
        selfCheckItems: [expect.objectContaining({ id: sampleTicket.selfCheckItems[0]!.id, question: 'Обновлённый вопрос?' })],
      }),
    ));

    // Delete existing item
    fireEvent.click(screen.getByRole('button', { name: /Удалить вопрос:/ }));
    await waitFor(() => expect(onUpdateTicket).toHaveBeenCalledWith({ selfCheckItems: [] }));
  });
});
