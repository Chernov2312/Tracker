import type { TicketStatus } from '@tracker/shared';
import { TICKET_STATUS_LIST } from '../exams/ticketStatusConfig.js';

export type TicketHotkeyAction =
  | { type: 'status'; status: TicketStatus }
  | { type: 'back' }
  | null;

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }

  const element = target as { tagName?: unknown; isContentEditable?: unknown };
  if (element.isContentEditable === true) {
    return true;
  }

  if (typeof element.tagName === 'string') {
    const tag = element.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  return false;
}

export function resolveTicketHotkey(event: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: EventTarget | null;
}): TicketHotkeyAction {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  if (isEditableTarget(event.target ?? null)) {
    return null;
  }

  if (event.key === 'Escape') {
    return { type: 'back' };
  }

  const digitIndex = Number(event.key) - 1;
  if (event.key.length === 1 && digitIndex >= 0 && digitIndex < TICKET_STATUS_LIST.length) {
    const statusMeta = TICKET_STATUS_LIST[digitIndex];
    if (statusMeta) {
      return { type: 'status', status: statusMeta.value };
    }
  }

  return null;
}
