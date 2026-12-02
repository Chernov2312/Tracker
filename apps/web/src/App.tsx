import { useQuery } from '@tanstack/react-query';
import { HealthResponseSchema, type UserDto } from '@tracker/shared';
import { BookOpen, Loader2, LogOut, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, type AuthStatus, useAuth } from './features/auth/AuthContext.js';
import { LoginForm } from './features/auth/LoginForm.js';
import { RegisterForm } from './features/auth/RegisterForm.js';

const healthStatus = {
  pending: 'Проверяем подключение…',
  success: 'Сервис работает',
  error: 'Сервис недоступен. Обновите страницу.',
};

interface AppProps {
  initialPath?: string;
  initialAuthStatus?: AuthStatus;
  initialUser?: UserDto | null;
}

function getBrowserPath(fallback = '/'): string {
  if (typeof window === 'undefined') {
    return fallback;
  }
  return window.location.pathname || fallback;
}

function SessionWorkspace() {
  const { user } = useAuth();

  return (
    <section className="animate-enter mx-auto max-w-xl rounded-xl border border-zinc-200 bg-zinc-50/60 p-8 text-center">
      <h2 className="text-lg font-semibold tracking-tight text-zinc-950">
        Добро пожаловать{user ? `, ${user.email}` : ''}
      </h2>
      <p className="mt-2 text-sm text-zinc-500">
        У вас пока нет экзаменов. Добавьте первый предмет и список билетов, чтобы отслеживать прогресс подготовки.
      </p>
      <div className="mt-6 flex justify-center">
        <button
          type="button"
          disabled
          title="Создание экзамена появится в следующей задаче"
          className="spring-btn inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white opacity-60"
        >
          <Plus aria-hidden="true" className="size-4" />
          Новый экзамен
        </button>
      </div>
    </section>
  );
}

function AppContent({ initialPath }: { initialPath?: string }) {
  const [path, setPath] = useState<string>(() => initialPath ?? getBrowserPath());
  const { status, setSession, logout } = useAuth();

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

  const navigate = useCallback((nextPath: string, options?: { replace?: boolean }) => {
    setPath(nextPath);
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      if (options?.replace) {
        window.history.replaceState(null, '', nextPath);
      } else {
        window.history.pushState(null, '', nextPath);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handlePopState = () => {
      setPath(window.location.pathname || '/');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isAuthPage = path === '/login' || path === '/register';

  useEffect(() => {
    if (status === 'unauthenticated' && !isAuthPage) {
      navigate('/login', { replace: true });
    } else if (status === 'authenticated' && isAuthPage) {
      navigate('/', { replace: true });
    }
  }, [status, isAuthPage, navigate]);

  let pageContent;
  if (status === 'loading') {
    pageContent = (
      <div
        role="status"
        className="mx-auto flex max-w-sm items-center justify-center gap-2 py-12 text-sm text-zinc-500"
      >
        <Loader2 aria-hidden="true" className="size-4 animate-spin" />
        Проверяем сессию…
      </div>
    );
  } else if (status === 'authenticated') {
    pageContent = <SessionWorkspace />;
  } else if (path === '/register') {
    pageContent = (
      <RegisterForm
        onNavigateLogin={() => navigate('/login')}
        onSuccess={(payload) => {
          if (payload.accessToken) {
            setSession({ accessToken: payload.accessToken, user: payload.user });
            navigate('/', { replace: true });
          }
        }}
      />
    );
  } else {
    pageContent = (
      <LoginForm
        onNavigateRegister={() => navigate('/register')}
        onSuccess={(payload) => {
          setSession({ accessToken: payload.accessToken, user: payload.user });
          navigate('/', { replace: true });
        }}
      />
    );
  }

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
          <a
            href="/"
            onClick={(event) => {
              event.preventDefault();
              navigate(status === 'authenticated' ? '/' : '/login');
            }}
            className="flex items-center gap-2 text-zinc-950 hover:text-zinc-700"
          >
            <BookOpen aria-hidden="true" className="size-4 text-zinc-500" />
            Сессия
          </a>
          <div className="flex items-center gap-3">
            <span role="status" className="text-xs font-normal text-zinc-500">
              {healthStatus[health.status]}
            </span>
            {status === 'authenticated' && (
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Выйти из аккаунта"
                className="spring-btn inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
              >
                <LogOut aria-hidden="true" className="size-3.5" />
                Выйти
              </button>
            )}
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl scroll-mt-12 px-4 py-12 sm:px-6">
        <div className="mx-auto mb-8 max-w-sm text-center">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-zinc-950">
            Трекер подготовки к сессии
          </h1>
        </div>
        {pageContent}
      </main>
    </div>
  );
}

export function App({ initialPath, initialAuthStatus, initialUser }: AppProps) {
  return (
    <AuthProvider initialStatus={initialAuthStatus} initialUser={initialUser}>
      <AppContent initialPath={initialPath} />
    </AuthProvider>
  );
}
