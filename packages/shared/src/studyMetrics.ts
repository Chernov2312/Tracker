export interface StudyPaceInput {
  totalTickets: number;
  doneTickets: number;
  daysLeft: number;
}

export interface StudyPace {
  remainingTickets: number;
  ticketsPerDay: number;
  status: 'completed' | 'urgent' | 'normal';
}

/** Counts are nonnegative integers with done <= total; daysLeft is a signed integer. */
export function calculateStudyPace({ totalTickets, doneTickets, daysLeft }: StudyPaceInput): StudyPace {
  const remainingTickets = Math.max(0, totalTickets - doneTickets);
  if (remainingTickets === 0) {
    return { remainingTickets, ticketsPerDay: 0, status: 'completed' };
  }
  if (daysLeft <= 0) {
    return { remainingTickets, ticketsPerDay: remainingTickets, status: 'urgent' };
  }
  return { remainingTickets, ticketsPerDay: Math.ceil(remainingTickets / daysLeft), status: 'normal' };
}

/** Counts follow the same domain as StudyPaceInput; an empty exam has zero chance. */
export function calculatePassChance({ totalTickets, doneTickets }: Pick<StudyPaceInput, 'totalTickets' | 'doneTickets'>): number {
  if (totalTickets <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((doneTickets / totalTickets) * 100)));
}
