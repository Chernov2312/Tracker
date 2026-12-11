import { Check, Link2, Loader2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

interface ShareExamMenuProps {
  shareToken: string | null;
  pending: boolean;
  error: string | null;
  onEnable: () => void;
  onDisable: () => void;
}

export function sharePagePath(token: string): string {
  return `/share/${encodeURIComponent(token)}`;
}

export function sharePageUrl(token: string): string {
  const path = sharePagePath(token);
  if (typeof window === 'undefined') {
    return path;
  }
  return `${window.location.origin}${path}`;
}

export function ShareExamMenu({ shareToken, pending, error, onEnable, onDisable }: ShareExamMenuProps) {
  const [open, setOpen] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const switchId = useId();
  const enabled = shareToken !== null;
  const copied = shareToken !== null && copiedToken === shareToken;

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setCopiedToken(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setCopiedToken(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function copyLink() {
    if (!shareToken) return;
    const url = sharePageUrl(shareToken);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(shareToken);
    } catch {
      setCopiedToken(null);
    }
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() =>
          setOpen((prev) => {
            if (prev) setCopiedToken(null);
            return !prev;
          })
        }
        className="spring-btn inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
      >
        <Link2 aria-hidden="true" className="size-3.5" />
        <span>Поделиться</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Публичная ссылка"
          className="animate-enter absolute left-0 top-full z-20 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-surface p-3 shadow-lg sm:left-auto sm:right-0"
        >
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={switchId} className="text-xs font-medium text-fg">
              Доступ по ссылке
            </label>
            <button
              id={switchId}
              type="button"
              role="switch"
              aria-label="Доступ по ссылке"
              aria-checked={enabled}
              disabled={pending}
              onClick={() => (enabled ? onDisable() : onEnable())}
              className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg disabled:opacity-60 ${
                enabled ? 'border-transparent bg-cta' : 'border-border bg-surface-muted'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute left-0.5 top-0.5 size-3.5 rounded-full bg-surface shadow-sm transition-transform ${
                  enabled ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          <p className="mt-2 text-xs text-fg-secondary">
            {enabled
              ? 'По ссылке видны билеты, шпаргалки и вопросы. Статусы подготовки скрыты.'
              : 'Ссылка выключена. Включить можно в любой момент.'}
          </p>
          <label className="mt-3 block text-xs font-medium text-fg-muted" htmlFor={`${switchId}-url`}>
            Ссылка
          </label>
          <input
            id={`${switchId}-url`}
            readOnly
            value={shareToken ? sharePageUrl(shareToken) : ''}
            placeholder="Ссылка появится после включения"
            className="mt-1 w-full rounded-md border border-border bg-page px-2 py-1.5 font-mono text-[11px] text-fg placeholder:text-fg-muted"
          />
          <button
            type="button"
            disabled={!enabled || pending}
            onClick={() => void copyLink()}
            className="spring-btn mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-cta px-2.5 py-1.5 text-xs font-medium text-cta-fg hover:bg-cta-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? (
              <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
            ) : copied && enabled ? (
              <Check aria-hidden="true" className="size-3.5" />
            ) : (
              <Link2 aria-hidden="true" className="size-3.5" />
            )}
            {copied && enabled ? 'Ссылка скопирована' : 'Скопировать ссылку'}
          </button>
          {error && (
            <p role="alert" className="mt-2 text-xs text-danger-fg">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
