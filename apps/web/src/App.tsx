import { useQuery } from '@tanstack/react-query';
import { HealthResponseSchema } from '@tracker/shared';
import { BookOpen } from 'lucide-react';
import { RegisterForm } from './features/auth/RegisterForm.js';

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
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-12 max-w-3xl items-center justify-between gap-2 px-4 text-sm font-medium sm:px-6">
          <span className="flex items-center gap-2">
            <BookOpen aria-hidden="true" className="size-4 text-zinc-500" />
            Сессия
          </span>
          <span role="status" className="text-xs font-normal text-zinc-500">
            {healthStatus[health.status]}
          </span>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl scroll-mt-12 px-4 py-12 sm:px-6">
        <div className="mx-auto mb-8 max-w-sm">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-zinc-950">
            Трекер подготовки к сессии
          </h1>
        </div>
        <RegisterForm />
      </main>
    </div>
  );
}
