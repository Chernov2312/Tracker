import type { TicketDetails } from '@tracker/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { isTicketDetails, mapAiErrorMessage, parseUpdatedTicketPayload } from '../exams/examsApi.js';
import { isEditableTarget, resolveTicketHotkey } from './ticketHotkeys.js';
import { TicketPage } from './TicketPage.js';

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
});
