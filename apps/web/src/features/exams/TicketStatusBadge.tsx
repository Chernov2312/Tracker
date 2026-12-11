import type { TicketStatus } from '@tracker/shared';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TICKET_STATUS_LIST, TICKET_STATUS_META } from './ticketStatusConfig.js';

interface TicketStatusBadgeProps {
  status: TicketStatus;
  disabled?: boolean;
  onChange: (nextStatus: TicketStatus) => void;
}

export function TicketStatusBadge({
  status,
  disabled = false,
  onChange,
}: TicketStatusBadgeProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const meta = TICKET_STATUS_META[status];

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative inline-block shrink-0"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`spring-btn inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${meta.badgeClass}`}
      >
        <span aria-hidden="true" className={`size-1.5 rounded-full ${meta.dotClass}`} />
        {meta.label}
      </button>

      {open && (
        <div
          role="menu"
          className="animate-enter absolute right-0 top-full z-20 mt-1.5 w-40 rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          {TICKET_STATUS_LIST.map((item) => {
            const selected = item.value === status;
            return (
              <button
                key={item.value}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  setOpen(false);
                  if (!selected) {
                    onChange(item.value);
                  }
                }}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-fg hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
              >
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className={`size-2 rounded-full ${item.dotClass}`} />
                  {item.label}
                </span>
                {selected && <Check aria-hidden="true" className="size-3.5 text-fg-secondary" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
