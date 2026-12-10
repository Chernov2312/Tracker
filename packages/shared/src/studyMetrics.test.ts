import { describe, expect, it } from 'vitest';
import { calculatePassChance, calculateStudyPace, type TicketStatus } from './index.js';

describe('calculateStudyPace', () => {
  it.each([
    [10, 10, 5], [10, 10, 0], [10, 10, -5], [0, 0, 5], [0, 0, 0], [0, 0, -5],
  ])('treats a completed or empty exam as completed (%i, %i, %i)', (totalTickets, doneTickets, daysLeft) => {
    expect(calculateStudyPace({ totalTickets, doneTickets, daysLeft })).toEqual({
      remainingTickets: 0, ticketsPerDay: 0, status: 'completed',
    });
  });

  it.each([0, -1, -30])('marks unfinished work urgent when daysLeft is %i', (daysLeft) => {
    expect(calculateStudyPace({ totalTickets: 10, doneTickets: 3, daysLeft })).toEqual({
      remainingTickets: 7, ticketsPerDay: 7, status: 'urgent',
    });
  });

  it.each([
    [10, 3, 3, 7, 3], [10, 4, 3, 6, 2], [10, 8, 50, 2, 1], [10, 0, 1, 10, 10],
  ])('calculates the daily workload with upward rounding (%i, %i, %i)', (totalTickets, doneTickets, daysLeft, remainingTickets, ticketsPerDay) => {
    const input = Object.freeze({ totalTickets, doneTickets, daysLeft });
    expect(calculateStudyPace(input)).toEqual({ remainingTickets, ticketsPerDay, status: 'on_track' });
    expect(input).toEqual({ totalTickets, doneTickets, daysLeft });
  });
});

describe('calculatePassChance', () => {
  it.each<{ statuses: TicketStatus[]; percent: number }>([
    { statuses: [], percent: 0 },
    { statuses: ['not_started', 'in_progress', 'repeat'], percent: 0 },
    { statuses: ['done', 'done'], percent: 100 },
    { statuses: ['done', 'not_started', 'repeat'], percent: 33 },
    { statuses: ['done', 'done', 'in_progress'], percent: 67 },
    { statuses: ['done', 'not_started', 'not_started', 'repeat', 'repeat', 'in_progress'], percent: 17 },
    { statuses: ['done', 'not_started', 'repeat', 'in_progress'], percent: 25 },
  ])('returns $percent percent for $statuses', ({ statuses, percent }) => {
    const tickets = Object.freeze(statuses.map(status => Object.freeze({ status })));
    expect(calculatePassChance(tickets)).toBe(percent);
    expect(tickets.map(t => t.status)).toEqual(statuses);
  });
});
