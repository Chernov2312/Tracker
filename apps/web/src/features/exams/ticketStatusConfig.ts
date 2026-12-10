import type { TicketStatus } from '@tracker/shared';

export interface TicketStatusMeta {
  value: TicketStatus;
  label: string;
  dotClass: string;
  badgeClass: string;
}

export const TICKET_STATUS_LIST: TicketStatusMeta[] = [
  {
    value: 'not_started',
    label: 'Не начат',
    dotClass: 'bg-[var(--st-not-dot)]',
    badgeClass:
      'bg-[var(--st-not-bg)] text-[var(--st-not-fg)] border-[var(--st-not-bd)]',
  },
  {
    value: 'in_progress',
    label: 'В работе',
    dotClass: 'bg-[var(--st-prog-dot)]',
    badgeClass:
      'bg-[var(--st-prog-bg)] text-[var(--st-prog-fg)] border-[var(--st-prog-bd)]',
  },
  {
    value: 'repeat',
    label: 'Повторить',
    dotClass: 'bg-[var(--st-rep-dot)]',
    badgeClass:
      'bg-[var(--st-rep-bg)] text-[var(--st-rep-fg)] border-[var(--st-rep-bd)]',
  },
  {
    value: 'done',
    label: 'Готов',
    dotClass: 'bg-[var(--st-done-dot)]',
    badgeClass:
      'bg-[var(--st-done-bg)] text-[var(--st-done-fg)] border-[var(--st-done-bd)]',
  },
];

export const TICKET_STATUS_META: Record<TicketStatus, TicketStatusMeta> = {
  not_started: TICKET_STATUS_LIST[0]!,
  in_progress: TICKET_STATUS_LIST[1]!,
  repeat: TICKET_STATUS_LIST[2]!,
  done: TICKET_STATUS_LIST[3]!,
};
