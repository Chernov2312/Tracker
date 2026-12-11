import { calculatePassChance, type TicketDto, type TicketStatus } from '@tracker/shared';

export type TicketFilter = 'all' | TicketStatus;

export interface ExamProgress {
  totalTickets: number;
  doneTickets: number;
  progressPercent: number;
}

export function calculateProgress(tickets: readonly Pick<TicketDto, 'status'>[]): ExamProgress {
  const totalTickets = tickets.length;
  const doneTickets = tickets.filter((ticket) => ticket.status === 'done').length;
  const progressPercent = calculatePassChance({ totalTickets, doneTickets });

  return {
    totalTickets,
    doneTickets,
    progressPercent,
  };
}

export function calculateDaysRemaining(examDate: string, now: Date = new Date()): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(examDate);
  if (!match) {
    return 0;
  }

  const targetUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);

  return Math.max(0, diffDays);
}

export function filterTickets(
  tickets: readonly TicketDto[],
  filter: TicketFilter,
  query: string,
): TicketDto[] {
  const normalizedQuery = query.trim().toLowerCase();

  return tickets.filter((ticket) => {
    if (filter !== 'all' && ticket.status !== filter) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const num = `#${String(ticket.orderIndex).padStart(2, '0')}`;
    return (
      ticket.title.toLowerCase().includes(normalizedQuery) ||
      num.includes(normalizedQuery) ||
      String(ticket.orderIndex).includes(normalizedQuery)
    );
  });
}
