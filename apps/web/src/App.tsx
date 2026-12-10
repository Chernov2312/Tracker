import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ExamDto, HealthResponseSchema, type TicketStatus, type UserDto } from '@tracker/shared';
import { BookOpen, ChevronDown, Loader2, LogOut, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthProvider, type AuthStatus, useAuth } from './features/auth/AuthContext.js';
import { LoginForm } from './features/auth/LoginForm.js';
import { RegisterForm } from './features/auth/RegisterForm.js';
import { AddTicketsDialog } from './features/exams/AddTicketsDialog.js';
import { CreateExamDialog } from './features/exams/CreateExamDialog.js';
import { DeleteExamDialog } from './features/exams/DeleteExamDialog.js';
import { ExamTrackerPage } from './features/exams/ExamTrackerPage.js';
import {
  deleteExam,
  type ExamDetailsResponse,
  fetchExamDetails,
  fetchExams,
  updateTicketStatus,
} from './features/exams/examsApi.js';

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

function ExamSwitcher({
  exams,
  activeExamId,
  onSelect,
}: {
  exams: { id: string; title: string }[];
  activeExamId: string | null;
  onSelect: (examId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (exams.length === 0) {
    return null;
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="spring-btn inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
      >
        Предметы
        <ChevronDown aria-hidden="true" className="size-3.5 text-zinc-400" />
      </button>

      {open && (
        <div
          role="menu"
          className="animate-enter absolute right-0 top-full z-20 mt-1.5 w-52 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg"
        >
          {exams.map((exam) => {
            const active = exam.id === activeExamId;
            return (
              <button
                key={exam.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  onSelect(exam.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs ${
                  active
                    ? 'bg-zinc-100 font-medium text-zinc-950'
                    : 'text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950'
                }`}
              >
                <span className="truncate">{exam.title}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AppContent({ initialPath }: { initialPath?: string }) {
  const [path, setPath] = useState<string>(() => initialPath ?? getBrowserPath());
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [addTicketsTarget, setAddTicketsTarget] = useState<{ examId: string; accessToken: string | null } | null>(null);

  const queryClient = useQueryClient();
  const { status, accessToken, user, setSession, logout } = useAuth();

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

  const examsQuery = useQuery({
    queryKey: ['exams', accessToken],
    enabled: status === 'authenticated' && Boolean(accessToken),
    queryFn: ({ signal }) => fetchExams(accessToken, signal),
  });

  const exams = examsQuery.data ?? [];
  const activeExamId =
    selectedExamId && exams.some((exam) => exam.id === selectedExamId)
      ? selectedExamId
      : (exams[0]?.id ?? null);
  const activeExam = exams.find((exam) => exam.id === activeExamId) ?? null;

  const examDetailsQuery = useQuery({
    queryKey: ['exam', activeExamId, accessToken],
    enabled: status === 'authenticated' && Boolean(accessToken) && Boolean(activeExamId),
    queryFn: ({ signal }) => fetchExamDetails(activeExamId!, accessToken, signal),
  });

  const updateTicketMutation = useMutation({
    mutationFn: ({ ticketId, nextStatus }: { ticketId: string; nextStatus: TicketStatus }) =>
      updateTicketStatus(ticketId, nextStatus, accessToken),
    onMutate: async ({ ticketId, nextStatus }) => {
      const queryKey = ['exam', activeExamId, accessToken];
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<ExamDetailsResponse>(queryKey);

      if (previous) {
        queryClient.setQueryData<ExamDetailsResponse>(queryKey, {
          ...previous,
          tickets: previous.tickets.map((ticket) =>
            ticket.id === ticketId ? { ...ticket, status: nextStatus } : ticket,
          ),
        });
      }

      return { previous, queryKey };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.queryKey, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['exam', activeExamId, accessToken] });
    },
  });

  const deleteExamMutation = useMutation({
    mutationFn: (examId: string) => deleteExam(examId, accessToken),
    onSuccess: (_data, deletedExamId) => {
      const remainingExams = (
        queryClient.getQueryData<ExamDto[]>(['exams', accessToken]) ?? []
      ).filter((item) => item.id !== deletedExamId);

      queryClient.setQueryData<ExamDto[]>(['exams', accessToken], remainingExams);
      queryClient.removeQueries({ queryKey: ['exam', deletedExamId, accessToken] });
      setSelectedExamId(remainingExams[0]?.id ?? null);
      setDeleteDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['exams', accessToken] });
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
    if (examsQuery.isLoading) {
      pageContent = (
        <div
          role="status"
          className="mx-auto flex max-w-sm items-center justify-center gap-2 py-12 text-sm text-zinc-500"
        >
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          Загружаем экзамены…
        </div>
      );
    } else if (examsQuery.isError) {
      pageContent = (
        <div
          role="alert"
          className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700"
        >
          {examsQuery.error.message}
        </div>
      );
    } else if (!activeExam) {
      pageContent = (
        <section className="animate-enter mx-auto max-w-xl rounded-xl border border-zinc-200 bg-zinc-50/60 p-8 text-center">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
            Добро пожаловать{user ? `, ${user.email}` : ''}
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            У вас пока нет экзаменов. Добавьте первый предмет и список билетов, чтобы отслеживать прогресс подготовки.
          </p>
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => setCreateDialogOpen(true)}
              className="spring-btn inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
            >
              <Plus aria-hidden="true" className="size-4" />
              Новый экзамен
            </button>
          </div>
        </section>
      );
    } else if (examDetailsQuery.isLoading) {
      pageContent = (
        <div
          role="status"
          className="mx-auto flex max-w-sm items-center justify-center gap-2 py-12 text-sm text-zinc-500"
        >
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          Загружаем билеты…
        </div>
      );
    } else if (examDetailsQuery.isError) {
      pageContent = (
        <div
          role="alert"
          className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700"
        >
          {examDetailsQuery.error.message}
        </div>
      );
    } else {
      const details = examDetailsQuery.data;
      pageContent = (
        <ExamTrackerPage
          exam={details?.exam ?? activeExam}
          tickets={details?.tickets ?? []}
          isUpdatingTicketId={
            updateTicketMutation.isPending ? updateTicketMutation.variables.ticketId : null
          }
          updateError={updateTicketMutation.isError ? updateTicketMutation.error.message : null}
          onStatusChange={(ticketId, nextStatus) =>
            updateTicketMutation.mutate({ ticketId, nextStatus })
          }
          onDeleteExam={() => {
            deleteExamMutation.reset();
            setDeleteDialogOpen(true);
          }}
          onAddTickets={() => setAddTicketsTarget({ examId: activeExam.id, accessToken })}
        />
      );
    }
  } else {
    pageContent = (
      <>
        <div className="mx-auto mb-8 max-w-sm text-center">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-zinc-950">
            Трекер подготовки к сессии
          </h1>
        </div>
        {path === '/register' ? (
          <RegisterForm
            onNavigateLogin={() => navigate('/login')}
            onSuccess={(payload) => {
              if (payload.accessToken) {
                setSession({ accessToken: payload.accessToken, user: payload.user });
                navigate('/', { replace: true });
              }
            }}
          />
        ) : (
          <LoginForm
            onNavigateRegister={() => navigate('/register')}
            onSuccess={(payload) => {
              setSession({ accessToken: payload.accessToken, user: payload.user });
              navigate('/', { replace: true });
            }}
          />
        )}
      </>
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
          <div className="flex min-w-0 items-center gap-2">
            <a
              href="/"
              onClick={(event) => {
                event.preventDefault();
                navigate(status === 'authenticated' ? '/' : '/login');
              }}
              className="flex shrink-0 items-center gap-2 text-zinc-950 hover:text-zinc-700"
            >
              <BookOpen aria-hidden="true" className="size-4 text-zinc-500" />
              Сессия
            </a>
            {status === 'authenticated' && activeExam && (
              <>
                <span aria-hidden="true" className="text-zinc-300">
                  /
                </span>
                <span className="truncate text-zinc-600">{activeExam.title}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {status !== 'authenticated' && (
              <span role="status" className="text-xs font-normal text-zinc-500">
                {healthStatus[health.status]}
              </span>
            )}
            {status === 'authenticated' && (
              <>
                <ExamSwitcher
                  exams={exams}
                  activeExamId={activeExamId}
                  onSelect={(examId) => {
                    setAddTicketsTarget(null);
                    setSelectedExamId(examId);
                  }}
                />
                <button
                  type="button"
                  onClick={() => setCreateDialogOpen(true)}
                  className="spring-btn inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  <span className="hidden sm:inline">Новый экзамен</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddTicketsTarget(null);
                    void logout();
                  }}
                  aria-label="Выйти из аккаунта"
                  className="spring-btn inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
                >
                  <LogOut aria-hidden="true" className="size-3.5" />
                  <span className="hidden sm:inline">Выйти</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl scroll-mt-12 px-4 py-10 sm:px-6">
        {pageContent}
      </main>
      <CreateExamDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        accessToken={accessToken}
        onCreated={(created) => {
          setAddTicketsTarget(null);
          setSelectedExamId(created.id);
          void queryClient.invalidateQueries({ queryKey: ['exams', accessToken] });
        }}
      />
      {status === 'authenticated' && activeExam && examDetailsQuery.data &&
        addTicketsTarget?.examId === activeExam.id && addTicketsTarget.accessToken === accessToken && (
          <AddTicketsDialog
            key={`${addTicketsTarget.examId}:${addTicketsTarget.accessToken}`}
            exam={examDetailsQuery.data.exam}
            lastOrderIndex={examDetailsQuery.data.tickets.reduce((max, ticket) => Math.max(max, ticket.orderIndex), 0)}
            accessToken={accessToken}
            onClose={() => setAddTicketsTarget((current) => current === addTicketsTarget ? null : current)}
            onAdded={() => {
              void queryClient.invalidateQueries({ queryKey: ['exam', addTicketsTarget.examId, addTicketsTarget.accessToken] });
            }}
          />
        )}
      <DeleteExamDialog
        open={deleteDialogOpen && Boolean(activeExam)}
        examTitle={activeExam?.title ?? ''}
        isDeleting={deleteExamMutation.isPending}
        error={deleteExamMutation.isError ? deleteExamMutation.error.message : null}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={() => {
          if (activeExam) {
            deleteExamMutation.mutate(activeExam.id);
          }
        }}
      />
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
