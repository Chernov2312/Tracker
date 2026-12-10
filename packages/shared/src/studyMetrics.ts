import type { TicketDto } from './schemas.js';

export interface StudyPaceInput {
  totalTickets: number;
  doneTickets: number;
  daysLeft: number;
}

export interface StudyPace {
  remainingTickets: number;
  ticketsPerDay: number;
  status: 'completed' | 'urgent' | 'on_track';
}

/** Counts are nonnegative integers with done <= total; daysLeft is a signed integer. */
export function calculateStudyPace({ totalTickets, doneTickets, daysLeft }: StudyPaceInput): StudyPace {
  const remainingTickets = totalTickets - doneTickets;
  if (remainingTickets === 0) {
    return { remainingTickets, ticketsPerDay: 0, status: 'completed' };
  }
  if (daysLeft <= 0) {
    return { remainingTickets, ticketsPerDay: remainingTickets, status: 'urgent' };
  }
  return { remainingTickets, ticketsPerDay: Math.ceil(remainingTickets / daysLeft), status: 'on_track' };
}

export function calculatePassChance(tickets: readonly Pick<TicketDto, 'status'>[]): number {
  if (tickets.length === 0) return 0;
  const doneTickets = tickets.filter(ticket => ticket.status === 'done').length;
  return Math.round((doneTickets / tickets.length) * 100);
}
