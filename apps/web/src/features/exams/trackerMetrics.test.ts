import type { TicketDto } from '@tracker/shared';
import { describe, expect, it } from 'vitest';
import { calculateDaysRemaining, calculateProgress, filterTickets } from './trackerMetrics.js';

function makeTicket(orderIndex: number, title: string, status: TicketDto['status']): TicketDto {
  return {
    id: `t-${orderIndex}`,
    examId: 'exam-1',
    orderIndex,
    title,
    status,
    updatedAt: '2026-12-03T00:00:00.000Z',
  };
}

describe('calculateProgress', () => {
  it('returns 0% when there are no tickets', () => {
    expect(calculateProgress([])).toEqual({
      totalTickets: 0,
      doneTickets: 0,
      progressPercent: 0,
    });
  });

  it('computes rounded percentage of done tickets', () => {
    const tickets = [
      makeTicket(1, 'A', 'done'),
      makeTicket(2, 'B', 'done'),
      makeTicket(3, 'C', 'done'),
      makeTicket(4, 'D', 'in_progress'),
      makeTicket(5, 'E', 'repeat'),
      makeTicket(6, 'F', 'not_started'),
      makeTicket(7, 'G', 'not_started'),
      makeTicket(8, 'H', 'not_started'),
    ];

    expect(calculateProgress(tickets)).toEqual({
      totalTickets: 8,
      doneTickets: 3,
      progressPercent: 38,
    });
  });
});

describe('calculateDaysRemaining', () => {
  it('returns calendar day difference and clamps past dates to 0', () => {
    const now = new Date(2026, 11, 3, 22, 0, 0);

    expect(calculateDaysRemaining('2026-12-10', now)).toBe(7);
    expect(calculateDaysRemaining('2026-12-03', now)).toBe(0);
    expect(calculateDaysRemaining('2026-11-30', now)).toBe(0);
  });
});

describe('filterTickets', () => {
  const tickets = [
    makeTicket(1, 'Предел последовательности', 'done'),
    makeTicket(2, 'Теорема Ролля', 'repeat'),
    makeTicket(3, 'Интеграл Римана', 'in_progress'),
    makeTicket(4, 'Ряд Тейлора', 'not_started'),
  ];

  it('filters by status and search query', () => {
    expect(filterTickets(tickets, 'not_started', '').map((t) => t.orderIndex)).toEqual([4]);
    expect(filterTickets(tickets, 'in_progress', '').map((t) => t.orderIndex)).toEqual([3]);
    expect(filterTickets(tickets, 'repeat', '').map((t) => t.orderIndex)).toEqual([2]);
    expect(filterTickets(tickets, 'done', '').map((t) => t.orderIndex)).toEqual([1]);
    expect(filterTickets(tickets, 'all', 'ролля').map((t) => t.orderIndex)).toEqual([2]);
    expect(filterTickets(tickets, 'all', '#03').map((t) => t.orderIndex)).toEqual([3]);
    expect(filterTickets(tickets, 'done', 'ролля')).toEqual([]);
  });
});
