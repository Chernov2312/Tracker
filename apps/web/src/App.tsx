import { useQuery } from '@tanstack/react-query';
import { HealthResponseSchema } from '@tracker/shared';
import { BookOpen } from 'lucide-react';

const healthStatus = {
  pending: 'Проверяем подключение…',
  success: 'Сервис работает',
  error: 'Сервис недоступен. Обновите страницу.',
};

export function App() {
  const health = useQuery({
    queryKey: ['health'],
    retry: 1,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/health', { signal });
      if (!response.ok) {
        throw new Error('Сервис недоступен');
      }

      return HealthResponseSchema.parse(await response.json());
    },
  });

  return (
    <div className="min-h-screen bg-white text-zinc-950 antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-10 focus:rounded-md focus:bg-zinc-950 focus:px-3 focus:py-1 focus:text-sm focus:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
      >
        К основному содержимому
      </a>
      <header className="sticky top-0 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-12 max-w-3xl items-center gap-2 px-4 text-sm font-medium sm:px-6">
          <BookOpen aria-hidden="true" className="size-4 text-zinc-500" />
          Сессия
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl scroll-mt-12 px-4 py-14 sm:px-6">
        <h1 className="text-balance text-3xl font-bold tracking-tight">Трекер подготовки к сессии</h1>
        <p role="status" className="mt-4 text-sm text-zinc-600">{healthStatus[health.status]}</p>
      </main>
    </div>
  );
}
