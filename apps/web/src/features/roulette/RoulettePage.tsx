import { buildRoulettePool, calculatePassChance, drawRouletteTickets, type ExamDto, type RoulettePoolMode, type TicketDto } from '@tracker/shared';
import { ArrowLeft, Dices, Flame, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isEditableTarget } from '../tickets/ticketHotkeys.js';
import { PreparationTimer } from './PreparationTimer.js';
import { RouletteReel, SPIN_DURATION_MS } from './RouletteReel.js';
import { RouletteTicketCard } from './RouletteTicketCard.js';

interface RoulettePageProps {
  exam: ExamDto;
  tickets: readonly TicketDto[];
  accessToken: string | null;
  onBack: () => void;
  onRate: (id: string, status: 'done' | 'repeat') => Promise<void>;
}
interface Round {
  id: number;
  selected: TicketDto[];
  animate: boolean;
  requestedCount: 1 | 2;
}

export function RoulettePage({ exam, tickets, accessToken, onBack, onRate }: RoulettePageProps) {
  const [mode, setMode] = useState<RoulettePoolMode>('all');
  const [count, setCount] = useState<1 | 2>(1);
  const [usedIds, setUsedIds] = useState<Set<string>>(new Set());
  const [round, setRound] = useState<Round | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [rated, setRated] = useState<Record<string, 'done' | 'repeat'>>({});
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  const [streak, setStreak] = useState(0);
  const spinLock = useRef(false);
  const gradeLock = useRef(false);
  const mounted = useRef(false);
  const nextRound = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const pool = buildRoulettePool(tickets, mode);
  const available = pool.filter(ticket => !usedIds.has(ticket.id));
  const chance = calculatePassChance({ totalTickets: tickets.length, doneTickets: tickets.filter(ticket => ticket.status === 'done').length });
  const busy = spinning || savingId !== null;

  useEffect(() => {
    mounted.current = true;
    root.current?.focus();
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !isEditableTarget(event.target)
        && !document.querySelector('[aria-modal="true"], dialog[open]')) onBack();
    };
    window.addEventListener('keydown', keyDown);
    return () => window.removeEventListener('keydown', keyDown);
  }, [onBack]);
  useEffect(() => {
    if (!spinning) return;
    const timeout = window.setTimeout(() => {
      spinLock.current = false;
      setSpinning(false);
    }, SPIN_DURATION_MS + 80);
    return () => window.clearTimeout(timeout);
  }, [spinning, round?.id]);

  function spin() {
    if (spinLock.current || gradeLock.current || pool.length === 0) return;
    const freshCycle = available.length === 0;
    const { selected } = drawRouletteTickets(freshCycle ? pool : available, count, Math.random);
    const animate = !(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false);
    spinLock.current = animate;
    setSpinning(animate);
    setUsedIds(new Set([...(freshCycle ? [] : usedIds), ...selected.map(ticket => ticket.id)]));
    setRound({ id: ++nextRound.current, selected, animate, requestedCount: count });
    setRated({});
    setError(null);
  }
  function changePool(next: RoulettePoolMode) {
    if (spinLock.current || gradeLock.current) return;
    setMode(next);
    setUsedIds(new Set());
    setRound(null);
    setRated({});
    setError(null);
  }
  async function rate(id: string, status: 'done' | 'repeat') {
    if (gradeLock.current || spinLock.current || rated[id]) return;
    gradeLock.current = true;
    setSavingId(id);
    setError(null);
    try {
      await onRate(id, status);
      if (!mounted.current) return;
      setRated(previous => ({ ...previous, [id]: status }));
      setStreak(previous => status === 'done' ? previous + 1 : 0);
    } catch (reason) {
      if (mounted.current) setError({ id, message: reason instanceof Error ? reason.message : 'Не удалось сохранить оценку. Попробуйте ещё раз.' });
    } finally {
      gradeLock.current = false;
      if (mounted.current) setSavingId(null);
    }
  }

  const primary = 'spring-btn inline-flex items-center gap-2 rounded-lg bg-cta px-4 py-2 text-sm font-medium text-cta-fg hover:bg-cta-hover disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';
  const reelTickets = round?.selected ?? pool.slice(0, count);
  return (
    <div ref={root} tabIndex={-1} className="animate-enter space-y-6 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fg">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 rounded text-sm text-fg-secondary hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg">
        <ArrowLeft aria-hidden="true" className="size-4" />К экзамену
      </button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-balance text-2xl font-bold tracking-tight text-fg"><Dices aria-hidden="true" className="size-5" />Рулетка билетов</h1>
          <p className="mt-1 wrap-anywhere text-sm text-fg-secondary">{exam.title}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span aria-live="polite" className="rounded-full border border-border bg-surface px-2.5 py-1.5 font-mono tabular-nums text-fg-secondary">Шанс вытянуть готовый: {chance}%</span>
          <span role="status" aria-label="Серия ответов" className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1.5 font-mono tabular-nums text-fg-secondary"><Flame aria-hidden="true" className="size-3.5 text-[var(--st-rep-dot)]" />Серия: {streak}</span>
        </div>
      </div>
      <section aria-label="Настройки и барабан" className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <label htmlFor="roulette-pool" className="mb-1.5 block text-xs text-fg-secondary">Пул билетов</label>
            <select id="roulette-pool" value={mode} disabled={busy} onChange={event => changePool(event.target.value as RoulettePoolMode)} className="rounded-lg border border-border bg-surface-elevated px-3 py-2 text-sm text-fg disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg">
              <option value="all">Все</option><option value="unfinished">Невыученные</option><option value="repeat">Повторить</option>
            </select>
          </div>
          <fieldset disabled={busy} className="space-y-1.5 disabled:opacity-50">
            <legend className="text-xs text-fg-secondary">Количество</legend>
            <div className="flex gap-3">
              {([1, 2] as const).map(value => (
                <label key={value} className="flex cursor-pointer items-center gap-1.5 text-sm text-fg-secondary">
                  <input type="radio" name="roulette-count" value={value} checked={count === value} onChange={() => setCount(value)} className="accent-cta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg" />{value === 1 ? '1 билет' : '2 билета'}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        {pool.length === 0 ? <p role="status" className="py-6 text-center text-sm text-fg-secondary">{tickets.length === 0 ? 'Добавьте билеты на странице экзамена, чтобы начать тренировку.' : 'В этом пуле нет билетов. Выберите другой пул.'}</p> : (
          <div className="space-y-3">
            {reelTickets.map((winner, lane) => (
              <RouletteReel key={`${round?.id ?? 0}:${lane}`} pool={pool} winner={winner} animate={spinning && (round?.animate ?? false)} />
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-fg-secondary">{pool.length > 0 && available.length === 0 ? 'Все билеты пула уже выпадали. Следующее вращение начнёт новый цикл.' : `В пуле: ${pool.length}. До конца цикла: ${available.length}.`}</p>
          <button type="button" onClick={spin} disabled={busy || pool.length === 0} className={primary}><RotateCw aria-hidden="true" className={`size-4 ${spinning ? 'animate-spin motion-reduce:animate-none' : ''}`} />{spinning ? 'Крутим…' : 'Крутить барабан'}</button>
        </div>
      </section>
      {spinning && <p role="status" className="text-sm text-fg-secondary">Выбираем билет…</p>}
      {round && !spinning && (
        <>
          {round.requestedCount === 2 && round.selected.length === 1 && (
            <p className="text-sm text-fg-secondary">
              {pool.length === 1 ? 'В выбранном пуле только один билет.' : 'В этом цикле остался один билет.'}
            </p>
          )}
          <PreparationTimer key={round.id} />
          <section aria-label="Выпавшие билеты" className="space-y-4">
            <p role="status" className="sr-only">Выпали: {round.selected.map(ticket => ticket.title).join('; ')}</p>
            {round.selected.map(ticket => (
              <RouletteTicketCard
                key={`${round.id}:${ticket.id}`}
                ticket={tickets.find(current => current.id === ticket.id) ?? ticket}
                accessToken={accessToken}
                savedRating={rated[ticket.id]}
                busy={busy}
                saving={savingId === ticket.id}
                error={error?.id === ticket.id ? error.message : undefined}
                onRate={status => void rate(ticket.id, status)}
              />
            ))}
          </section>
          <div className="flex justify-end"><button type="button" onClick={spin} disabled={busy || pool.length === 0} className={primary}><RotateCw aria-hidden="true" className="size-4" />Крутить ещё</button></div>
        </>
      )}
    </div>
  );
}
