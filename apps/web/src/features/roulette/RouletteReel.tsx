import type { TicketDto } from '@tracker/shared';
import { useEffect, useState } from 'react';

export const SPIN_DURATION_MS = 1600;
const WINNER_INDEX = 20;

export function RouletteReel({ pool, winner, animate }: { pool: readonly TicketDto[]; winner: TicketDto; animate: boolean }) {
  const [position, setPosition] = useState(animate ? 2 : WINNER_INDEX);
  useEffect(() => {
    if (!animate) return;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setPosition(WINNER_INDEX));
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [animate]);

  const strip = Array.from({ length: 24 }, (_, i) => i === WINNER_INDEX ? winner : pool[i % pool.length]!);
  return (
    <div aria-hidden="true" className="relative overflow-hidden rounded-xl border border-border-subtle bg-page py-4 [--roulette-card-width:9rem] sm:[--roulette-card-width:11rem]">
      <div className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-0.5 -translate-x-1/2 bg-[var(--st-rep-dot)]" />
      <div
        className="roulette-track relative left-1/2 flex w-max gap-3"
        style={{
          transform: `translateX(calc(-${position} * (var(--roulette-card-width) + 0.75rem) - var(--roulette-card-width) / 2))`,
          transition: animate ? `transform ${SPIN_DURATION_MS}ms var(--ease-out)` : 'none',
        }}
      >
        {strip.map((ticket, i) => (
          <div key={i} data-roulette-winner={i === WINNER_INDEX ? 'true' : undefined} className={`w-[var(--roulette-card-width)] shrink-0 rounded-lg border bg-surface p-3 ${i === WINNER_INDEX ? 'border-[var(--st-rep-dot)]' : 'border-border'}`}>
            <span className="font-mono text-xs font-medium tabular-nums text-fg">#{String(ticket.orderIndex).padStart(2, '0')}</span>
            <p className="mt-2 line-clamp-2 min-h-8 wrap-anywhere text-xs leading-4 text-fg-secondary">{ticket.title}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
