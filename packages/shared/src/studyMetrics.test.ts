import { describe, expect, it } from 'vitest';
import { calculatePassChance, calculateStudyPace } from './index.js';

describe('calculateStudyPace', () => {
  it.each([
    [10, 10, 5], [10, 10, 0], [10, 10, -5], [10, 12, 5], [0, 0, 5], [0, 0, 0], [0, 0, -5],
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
    expect(calculateStudyPace(input)).toEqual({ remainingTickets, ticketsPerDay, status: 'normal' });
    expect(input).toEqual({ totalTickets, doneTickets, daysLeft });
  });
});

describe('calculatePassChance', () => {
  it.each([
    [0, 0, 0], [3, 0, 0], [2, 2, 100], [2, 5, 100], [3, 1, 33], [3, 2, 67], [6, 1, 17], [4, 1, 25],
  ])('returns %i/%i as the rounded chance', (totalTickets, doneTickets, percent) => {
    const input = Object.freeze({ totalTickets, doneTickets });
    expect(calculatePassChance(input)).toBe(percent);
    expect(input).toEqual({ totalTickets, doneTickets });
  });
});
