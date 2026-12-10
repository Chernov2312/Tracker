import type { TicketDetails } from '@tracker/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { isTicketDetails, parseUpdatedTicketPayload } from '../exams/examsApi.js';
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
});
