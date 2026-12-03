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
    dotClass: 'bg-zinc-300',
    badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  },
  {
    value: 'in_progress',
    label: 'В работе',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    value: 'repeat',
    label: 'Повторить',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    value: 'done',
    label: 'Готов',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
];

export const TICKET_STATUS_META: Record<TicketStatus, TicketStatusMeta> = {
  not_started: TICKET_STATUS_LIST[0]!,
  in_progress: TICKET_STATUS_LIST[1]!,
  repeat: TICKET_STATUS_LIST[2]!,
  done: TICKET_STATUS_LIST[3]!,
};
