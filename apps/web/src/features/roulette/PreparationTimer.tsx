import { useEffect, useRef, useState } from 'react';

export function PreparationTimer() {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const previous = useRef(0);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      if (startedAt.current !== null) {
        setElapsed(previous.current + performance.now() - startedAt.current);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [running]);

  function start() {
    if (startedAt.current !== null) return;
    startedAt.current = performance.now();
    setRunning(true);
  }
  function pause() {
    if (startedAt.current === null) return;
    previous.current += performance.now() - startedAt.current;
    startedAt.current = null;
    setElapsed(previous.current);
    setRunning(false);
  }
  function reset() {
    previous.current = 0;
    startedAt.current = null;
    setElapsed(0);
    setRunning(false);
  }

  const seconds = Math.floor(elapsed / 1000);
  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const button = 'spring-btn rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-muted disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';
  return (
    <div role="group" aria-label="Секундомер подготовки" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="text-xs text-fg-secondary">Подготовка</span>
        <output aria-label="Время подготовки" aria-live="off" className="font-mono text-lg tabular-nums text-fg">{time}</output>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={start} disabled={running} className={button}>Старт</button>
        <button type="button" onClick={pause} disabled={!running} className={button}>Пауза</button>
        <button type="button" onClick={reset} className={button}>Сброс</button>
      </div>
    </div>
  );
}
