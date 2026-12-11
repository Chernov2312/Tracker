import type { TicketDto } from './schemas.js';

export type RoulettePoolMode = 'all' | 'unfinished' | 'repeat';

export interface RouletteDraw<T> {
  selected: T[];
  remaining: T[];
}

/** Input tickets have unique ids. Each call creates a new pool in source order. */
export function buildRoulettePool<T extends Pick<TicketDto, 'id' | 'status'>>(
  tickets: readonly T[],
  mode: RoulettePoolMode,
): T[] {
  return tickets.filter(ticket => {
    if (mode === 'all') return true;
    if (mode === 'repeat') return ticket.status === 'repeat';
    return ticket.status === 'not_started' || ticket.status === 'in_progress';
  });
}

/**
 * random returns a value in [0, 1). Pass the returned remaining pool to the next
 * draw; rebuild the pool only after it is exhausted to begin another cycle.
 */
export function drawRouletteTickets<T>(
  pool: readonly T[],
  count: 1 | 2,
  random: () => number,
): RouletteDraw<T> {
  const remaining = [...pool];
  const selected: T[] = [];
  while (selected.length < count && remaining.length > 0) {
    const index = Math.floor(random() * remaining.length);
    selected.push(remaining.splice(index, 1)[0]!);
  }
  return { selected, remaining };
}
