import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type AiStatusResponse,
  type ExamDto,
  HealthResponseSchema,
  type TicketDetails,
  type TicketDto,
  type TicketStatus,
  type UpdateExamInput,
  type UpdateTicketInput,
  type UserDto,
} from '@tracker/shared';
import { BookOpen, ChevronDown, Loader2, LogOut, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthProvider, type AuthStatus, useAuth } from './features/auth/AuthContext.js';
import { LoginForm } from './features/auth/LoginForm.js';
import { RegisterForm } from './features/auth/RegisterForm.js';
import { AddTicketsDialog } from './features/exams/AddTicketsDialog.js';
import { CreateExamDialog } from './features/exams/CreateExamDialog.js';
import { DeleteExamDialog } from './features/exams/DeleteExamDialog.js';
import { EditExamDialog } from './features/exams/EditExamDialog.js';
import { ExamTrackerPage } from './features/exams/ExamTrackerPage.js';
import { RoulettePage } from './features/roulette/RoulettePage.js';
import {
  AuthRequiredError,
  copySharedExam,
  deleteExam,
  deleteTicket,
  disableExamShare,
  enableExamShare,
  type ExamDetailsResponse,
  fetchAiStatus,
  fetchExamDetails,
  fetchExams,
  fetchSharedExam,
  fetchTicketDetails,
  generateTicketAiNotes,
  generateTicketAiQuestions,
  isTicketDetails,
  updateExam,
  updateTicket,
  updateTicketStatus,
} from './features/exams/examsApi.js';
import { ThemeToggle } from './features/theme/ThemeToggle.js';
import { useTheme } from './features/theme/useTheme.js';
import { SharedExamPage } from './features/share/SharedExamPage.js';
import { DeleteTicketDialog } from './features/tickets/DeleteTicketDialog.js';
import { TicketPage } from './features/tickets/TicketPage.js';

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

function shareTokenFromPath(path: string): string | null {
  const match = /^\/share\/([^/]+)$/.exec(path);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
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
        className="spring-btn inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
      >
        Предметы
        <ChevronDown aria-hidden="true" className="size-3.5 text-fg-muted" />
      </button>

      {open && (
        <div
          role="menu"
          className="animate-enter absolute right-0 top-full z-20 mt-1.5 w-52 rounded-lg border border-border bg-surface p-1 shadow-lg"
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
                    ? 'bg-surface-muted font-medium text-fg'
                    : 'text-fg-secondary hover:bg-surface-muted/70 hover:text-fg'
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
  const returnPathRef = useRef<string | null>(null);
  const shareToken = shareTokenFromPath(path);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [rouletteSession, setRouletteSession] = useState<{ examId: string; accessToken: string | null } | null>(null);
  const rouletteButtonRef = useRef<HTMLButtonElement>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editExamDialogOpen, setEditExamDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [addTicketsTarget, setAddTicketsTarget] = useState<{ examId: string; accessToken: string | null } | null>(null);
  const [ticketPendingDelete, setTicketPendingDelete] = useState<TicketDto | null>(null);

  const queryClient = useQueryClient();
  const { status, accessToken, user, setSession, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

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
  const rouletteActive = rouletteSession?.examId === activeExamId &&
    rouletteSession?.accessToken === accessToken;

  const examDetailsQuery = useQuery({
    queryKey: ['exam', activeExamId, accessToken],
    enabled: status === 'authenticated' && Boolean(accessToken) && Boolean(activeExamId),
    queryFn: ({ signal }) => fetchExamDetails(activeExamId!, accessToken, signal),
  });

  const examTickets = examDetailsQuery.data?.tickets ?? [];
  const activeTicketIndex = selectedTicketId
    ? examTickets.findIndex((ticket) => ticket.id === selectedTicketId)
    : -1;
  const activeTicketSummary = activeTicketIndex >= 0 ? examTickets[activeTicketIndex] ?? null : null;
  const activeTicketId = activeTicketSummary?.id ?? null;

  const ticketDetailsQuery = useQuery({
    queryKey: ['ticket', activeTicketId, accessToken],
    enabled: status === 'authenticated' && Boolean(accessToken) && Boolean(activeTicketId),
    queryFn: ({ signal }) => fetchTicketDetails(activeTicketId!, accessToken, signal),
  });

  const aiStatusQuery = useQuery({
    queryKey: ['ai-status', accessToken],
    enabled: status === 'authenticated' && Boolean(accessToken),
    retry: false,
    queryFn: ({ signal }) => fetchAiStatus(accessToken, signal),
  });

  const updateExamMutation = useMutation({
    mutationFn: ({ examId, input }: { examId: string; input: UpdateExamInput }) =>
      updateExam(examId, input, accessToken),
    onSuccess: (updatedExam) => {
      queryClient.setQueryData<ExamDto[]>(['exams', accessToken], (previous) =>
        previous
          ? previous.map((item) =>
              item.id === updatedExam.id
                ? { ...item, title: updatedExam.title, examDate: updatedExam.examDate }
                : item,
            )
          : previous,
      );
      queryClient.setQueryData<ExamDetailsResponse>(
        ['exam', updatedExam.id, accessToken],
        (previous) =>
          previous
            ? {
                ...previous,
                exam: {
                  ...previous.exam,
                  title: updatedExam.title,
                  examDate: updatedExam.examDate,
                },
              }
            : previous,
      );
      setEditExamDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['exams', accessToken] });
      void queryClient.invalidateQueries({ queryKey: ['exam', updatedExam.id, accessToken] });
    },
  });

  const deleteTicketMutation = useMutation({
    mutationFn: (ticketId: string) => deleteTicket(ticketId, accessToken),
    onSuccess: (_data, deletedTicketId) => {
      queryClient.removeQueries({ queryKey: ['ticket', deletedTicketId, accessToken] });
      if (selectedTicketId === deletedTicketId) {
        setSelectedTicketId(null);
      }
      setTicketPendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['exam', activeExamId, accessToken] });
      void queryClient.invalidateQueries({ queryKey: ['ticket'] });
    },
  });

  const generateAiNotesMutation = useMutation({
    mutationFn: ({ ticketId, mode }: { ticketId: string; mode: 'replace' | 'append' }) =>
      generateTicketAiNotes(ticketId, accessToken, mode),
    onSuccess: ({ ticket, remainingToday }) => {
      queryClient.setQueryData<TicketDetails>(['ticket', ticket.id, accessToken], ticket);
      queryClient.setQueryData<AiStatusResponse>(['ai-status', accessToken], (previous) =>
        previous ? { ...previous, remainingToday } : previous,
      );
      void queryClient.invalidateQueries({ queryKey: ['ai-status', accessToken] });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-status', accessToken] });
    },
  });

  const generateAiQuestionsMutation = useMutation({
    mutationFn: (ticketId: string) => generateTicketAiQuestions(ticketId, accessToken),
    onSuccess: ({ ticket, remainingToday }) => {
      queryClient.setQueryData<TicketDetails>(['ticket', ticket.id, accessToken], ticket);
      queryClient.setQueryData<AiStatusResponse>(['ai-status', accessToken], (previous) =>
        previous ? { ...previous, remainingToday } : previous,
      );
      void queryClient.invalidateQueries({ queryKey: ['ai-status', accessToken] });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-status', accessToken] });
    },
  });

  const updateTicketContentMutation = useMutation({
    mutationFn: ({ ticketId, input }: { ticketId: string; input: UpdateTicketInput }) =>
      updateTicket(ticketId, input, accessToken),
    onSuccess: (updatedTicket) => {
      queryClient.setQueryData<TicketDetails>(
        ['ticket', updatedTicket.id, accessToken],
        (previous) => {
          if (isTicketDetails(updatedTicket)) {
            return updatedTicket;
          }
          if (!previous) {
            return previous;
          }
          return {
            ...previous,
            ...updatedTicket,
          };
        },
      );
      if (activeExamId) {
        queryClient.setQueryData<ExamDetailsResponse>(
          ['exam', activeExamId, accessToken],
          (previous) => {
            if (!previous) return previous;
            return {
              ...previous,
              tickets: previous.tickets.map((ticket) =>
                ticket.id === updatedTicket.id
                  ? {
                      ...ticket,
                      title: updatedTicket.title,
                      status: updatedTicket.status,
                      updatedAt: updatedTicket.updatedAt,
                    }
                  : ticket,
              ),
            };
          },
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['exam', activeExamId, accessToken] });
    },
  });

  const updateTicketMutation = useMutation({
    mutationFn: ({ ticketId, nextStatus, accessToken }: {
      ticketId: string; nextStatus: TicketStatus; examId: string; accessToken: string | null;
    }) =>
      updateTicketStatus(ticketId, nextStatus, accessToken),
    onMutate: async ({ ticketId, nextStatus, examId, accessToken }) => {
      const queryKey = ['exam', examId, accessToken];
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
    onSettled: (_data, _error, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['exam', variables.examId, variables.accessToken] });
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
      setRouletteSession(null);
      setSelectedTicketId(null);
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
    if (status === 'unauthenticated' && !isAuthPage && !shareToken) {
      navigate('/login', { replace: true });
    } else if (status === 'authenticated' && isAuthPage) {
      const next = returnPathRef.current ?? '/';
      returnPathRef.current = null;
      navigate(next, { replace: true });
    }
  }, [status, isAuthPage, shareToken, navigate]);

  const sharedExamQuery = useQuery({
    queryKey: ['shared-exam', shareToken],
    enabled: Boolean(shareToken),
    queryFn: ({ signal }) => fetchSharedExam(shareToken!, signal),
  });

  const enableShareMutation = useMutation({
    mutationFn: (examId: string) => enableExamShare(examId, accessToken),
    onSuccess: (token, examId) => {
      queryClient.setQueryData<ExamDetailsResponse>(['exam', examId, accessToken], (current) =>
        current ? { ...current, exam: { ...current.exam, shareToken: token } } : current,
      );
    },
  });

  const disableShareMutation = useMutation({
    mutationFn: (examId: string) => disableExamShare(examId, accessToken),
    onSuccess: (_data, examId) => {
      queryClient.setQueryData<ExamDetailsResponse>(['exam', examId, accessToken], (current) =>
        current ? { ...current, exam: { ...current.exam, shareToken: null } } : current,
      );
    },
  });

  const copySharedMutation = useMutation({
    mutationFn: (token: string) => copySharedExam(token, accessToken),
    onSuccess: async (examId) => {
      setSelectedExamId(examId);
      setRouletteSession(null);
      setSelectedTicketId(null);
      await queryClient.invalidateQueries({ queryKey: ['exams', accessToken] });
      navigate('/');
    },
    onError: async (error) => {
      if (error instanceof AuthRequiredError && shareToken) {
        returnPathRef.current = `/share/${encodeURIComponent(shareToken)}`;
        await logout();
        navigate('/login');
      }
    },
  });

  const resetExamViewMutations = () => {
    updateTicketMutation.reset();
    updateTicketContentMutation.reset();
    generateAiNotesMutation.reset();
    generateAiQuestionsMutation.reset();
    enableShareMutation.reset();
    disableShareMutation.reset();
  };

  const openLoginForShare = () => {
    if (!shareToken) return;
    returnPathRef.current = `/share/${encodeURIComponent(shareToken)}`;
    navigate('/login');
  };

  const finishAuth = (payload: { accessToken: string; user?: UserDto | null }) => {
    setSession({ accessToken: payload.accessToken, user: payload.user ?? null });
    const next = returnPathRef.current ?? '/';
    returnPathRef.current = null;
    navigate(next, { replace: true });
  };

  let pageContent;
  if (shareToken) {
    const copyError = copySharedMutation.isError && !(copySharedMutation.error instanceof AuthRequiredError)
      ? copySharedMutation.error.message
      : null;
    pageContent = (
      <SharedExamPage
        exam={sharedExamQuery.data ?? null}
        isLoading={sharedExamQuery.isLoading}
        error={sharedExamQuery.isError ? sharedExamQuery.error.message : null}
        isCopying={copySharedMutation.isPending}
        copyError={copyError}
        onCopy={() => {
          if (status !== 'authenticated' || !accessToken) {
            openLoginForShare();
            return;
          }
          copySharedMutation.mutate(shareToken);
        }}
      />
    );
  } else if (status === 'loading') {
    pageContent = (
      <div
        role="status"
        className="mx-auto flex max-w-sm items-center justify-center gap-2 py-12 text-sm text-fg-muted"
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
          className="mx-auto flex max-w-sm items-center justify-center gap-2 py-12 text-sm text-fg-muted"
        >
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          Загружаем экзамены…
        </div>
      );
    } else if (examsQuery.isError) {
      pageContent = (
        <div
          role="alert"
          className="mx-auto max-w-md rounded-xl border border-danger-bd bg-danger-bg p-6 text-center text-sm text-danger-fg"
        >
          {examsQuery.error.message}
        </div>
      );
    } else if (!activeExam) {
      pageContent = (
        <section className="animate-enter mx-auto max-w-xl rounded-xl border border-border bg-surface p-8 text-center">
          <h1 className="text-xl font-semibold tracking-tight text-fg">
            Добро пожаловать{user ? `, ${user.email}` : ''}
          </h1>
          <p className="mt-2 text-sm text-fg-secondary">
            У вас пока нет экзаменов. Добавьте первый предмет и список билетов, чтобы отслеживать прогресс подготовки.
          </p>
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => setCreateDialogOpen(true)}
              className="spring-btn inline-flex items-center gap-2 rounded-lg bg-cta px-4 py-2 text-sm font-medium text-cta-fg hover:bg-cta-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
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
          className="mx-auto flex max-w-sm items-center justify-center gap-2 py-12 text-sm text-fg-muted"
        >
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          Загружаем билеты…
        </div>
      );
    } else if (examDetailsQuery.isError) {
      pageContent = (
        <div
          role="alert"
          className="mx-auto max-w-md rounded-xl border border-danger-bd bg-danger-bg p-6 text-center text-sm text-danger-fg"
        >
          {examDetailsQuery.error.message}
        </div>
      );
    } else if (rouletteActive) {
      pageContent = (
        <RoulettePage
          key={`${activeExam.id}:${accessToken}`}
          exam={examDetailsQuery.data?.exam ?? activeExam}
          tickets={examTickets}
          accessToken={accessToken}
          onBack={() => {
            updateTicketMutation.reset();
            setRouletteSession(null);
            requestAnimationFrame(() => rouletteButtonRef.current?.focus());
          }}
          onRate={async (ticketId, nextStatus) => {
            await updateTicketMutation.mutateAsync({ ticketId, nextStatus, examId: activeExam.id, accessToken });
          }}
        />
      );
    } else if (activeTicketId) {
      if (ticketDetailsQuery.isLoading) {
        pageContent = (
          <div
            role="status"
            className="mx-auto flex max-w-sm items-center justify-center gap-2 py-12 text-sm text-fg-muted"
          >
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            Загружаем билет…
          </div>
        );
      } else if (ticketDetailsQuery.isError || !ticketDetailsQuery.data) {
        pageContent = (
          <div className="mx-auto max-w-md space-y-4 text-center">
            <div
              role="alert"
              className="rounded-xl border border-danger-bd bg-danger-bg p-6 text-sm text-danger-fg"
            >
              {ticketDetailsQuery.error?.message ?? 'Не удалось загрузить билет.'}
            </div>
            <button
              type="button"
              onClick={() => setSelectedTicketId(null)}
              className="spring-btn rounded-lg border border-border bg-surface px-4 py-2 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg"
            >
              Назад к списку
            </button>
          </div>
        );
      } else {
        const currentTicket = ticketDetailsQuery.data;
        const prevTicket = activeTicketIndex > 0 ? examTickets[activeTicketIndex - 1] ?? null : null;
        const nextTicket =
          activeTicketIndex >= 0 && activeTicketIndex < examTickets.length - 1
            ? examTickets[activeTicketIndex + 1] ?? null
            : null;

        const resetTicketMutations = () => {
          updateTicketContentMutation.reset();
          generateAiNotesMutation.reset();
          generateAiQuestionsMutation.reset();
        };

        const aiError = generateAiNotesMutation.isError
          ? generateAiNotesMutation.error.message
          : generateAiQuestionsMutation.isError
            ? generateAiQuestionsMutation.error.message
            : null;

        pageContent = (
          <TicketPage
            key={currentTicket.id}
            ticket={currentTicket}
            totalTickets={examTickets.length}
            hasPrev={Boolean(prevTicket)}
            hasNext={Boolean(nextTicket)}
            isSaving={updateTicketContentMutation.isPending}
            saveError={
              updateTicketContentMutation.isError
                ? updateTicketContentMutation.error.message
                : null
            }
            aiStatus={aiStatusQuery.data ?? null}
            aiStatusError={aiStatusQuery.isError ? aiStatusQuery.error.message : null}
            aiError={aiError}
            isGeneratingNotes={
              generateAiNotesMutation.isPending &&
              generateAiNotesMutation.variables?.ticketId === currentTicket.id
            }
            isGeneratingQuestions={
              generateAiQuestionsMutation.isPending &&
              generateAiQuestionsMutation.variables === currentTicket.id
            }
            hotkeysDisabled={
              Boolean(ticketPendingDelete) ||
              createDialogOpen ||
              editExamDialogOpen ||
              deleteDialogOpen
            }
            onBack={() => {
              resetTicketMutations();
              setSelectedTicketId(null);
            }}
            onPrev={() => {
              if (prevTicket) {
                resetTicketMutations();
                setSelectedTicketId(prevTicket.id);
              }
            }}
            onNext={() => {
              if (nextTicket) {
                resetTicketMutations();
                setSelectedTicketId(nextTicket.id);
              }
            }}
            onUpdateTicket={(input) =>
              updateTicketContentMutation.mutateAsync({ ticketId: currentTicket.id, input })
            }
            onMarkDoneAndNext={async (input) => {
              if (input) {
                await updateTicketContentMutation.mutateAsync({
                  ticketId: currentTicket.id,
                  input,
                });
              }
              resetTicketMutations();
              setSelectedTicketId(nextTicket ? nextTicket.id : null);
            }}
            onDeleteTicket={() => {
              deleteTicketMutation.reset();
              setTicketPendingDelete(currentTicket);
            }}
            onGenerateAiNotes={(mode) => {
              generateAiQuestionsMutation.reset();
              generateAiNotesMutation.mutate({ ticketId: currentTicket.id, mode });
            }}
            onGenerateAiQuestions={() => {
              generateAiNotesMutation.reset();
              generateAiQuestionsMutation.mutate(currentTicket.id);
            }}
          />
        );
      }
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
            updateTicketMutation.mutate({ ticketId, nextStatus, examId: activeExam.id, accessToken })
          }
          rouletteButtonRef={rouletteButtonRef}
          onOpenRoulette={() => {
            setSelectedTicketId(null);
            setRouletteSession({ examId: activeExam.id, accessToken });
          }}
          onOpenTicket={(ticketId) => {
            updateTicketContentMutation.reset();
            generateAiNotesMutation.reset();
            generateAiQuestionsMutation.reset();
            setSelectedTicketId(ticketId);
          }}
          onEditExam={() => {
            updateExamMutation.reset();
            setEditExamDialogOpen(true);
          }}
          onDeleteExam={() => {
            deleteExamMutation.reset();
            setDeleteDialogOpen(true);
          }}
          shareToken={details?.exam.shareToken ?? null}
          sharePending={enableShareMutation.isPending || disableShareMutation.isPending}
          shareError={
            enableShareMutation.isError
              ? enableShareMutation.error.message
              : disableShareMutation.isError
                ? disableShareMutation.error.message
                : null
          }
          onEnableShare={() => {
            disableShareMutation.reset();
            if (activeExamId) enableShareMutation.mutate(activeExamId);
          }}
          onDisableShare={() => {
            enableShareMutation.reset();
            if (activeExamId) disableShareMutation.mutate(activeExamId);
          }}
          onAddTickets={() => setAddTicketsTarget({ examId: activeExam.id, accessToken })}
          onDeleteTicket={(ticket) => {
            deleteTicketMutation.reset();
            setTicketPendingDelete(ticket);
          }}
        />
      );
    }
  } else {
    pageContent = (
      <>
        <div className="mx-auto mb-8 max-w-sm text-center">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-fg">
            Трекер подготовки к сессии
          </h1>
        </div>
        {path === '/register' ? (
          <RegisterForm
            onNavigateLogin={() => navigate('/login')}
            onSuccess={(payload) => {
              if (payload.accessToken) {
                finishAuth({ accessToken: payload.accessToken, user: payload.user });
              }
            }}
          />
        ) : (
          <LoginForm
            onNavigateRegister={() => navigate('/register')}
            onSuccess={(payload) => {
              finishAuth(payload);
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-page text-fg antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-20 focus:rounded-md focus:bg-cta focus:px-3 focus:py-1 focus:text-sm focus:text-cta-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
      >
        К основному содержимому
      </a>
      <header className="topbar-glass sticky top-0 z-10 border-b border-border backdrop-blur">
        <div className="mx-auto flex h-12 max-w-3xl items-center justify-between gap-2 px-4 text-sm font-medium sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <a
              href="/"
              onClick={(event) => {
                event.preventDefault();
                resetExamViewMutations();
                setRouletteSession(null);
                setSelectedTicketId(null);
                navigate(status === 'authenticated' ? '/' : '/login');
              }}
              className="flex shrink-0 items-center gap-2 text-fg hover:text-fg-secondary"
            >
              <BookOpen aria-hidden="true" className="size-4 text-fg-muted" />
              Сессия
            </a>
            {status === 'authenticated' && !shareToken && activeExam && (
              <span className="hidden min-w-0 items-center gap-2 sm:flex">
                <span aria-hidden="true" className="text-fg-muted">
                  /
                </span>
                {activeTicketSummary || rouletteActive ? (
                  <button
                    type="button"
                    onClick={() => {
                      resetExamViewMutations();
                      setRouletteSession(null);
                      setSelectedTicketId(null);
                    }}
                    className="truncate text-fg-secondary hover:text-fg hover:underline"
                  >
                    {activeExam.title}
                  </button>
                ) : (
                  <span className="truncate text-fg-secondary">{activeExam.title}</span>
                )}
              </span>
            )}
            {status === 'authenticated' && !shareToken && activeTicketSummary && (
              <>
                <span aria-hidden="true" className="text-fg-muted">
                  /
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-fg">
                  #{String(activeTicketSummary.orderIndex).padStart(2, '0')}
                </span>
              </>
            )}
            {status === 'authenticated' && !shareToken && rouletteActive && (
              <span className="hidden items-center gap-2 sm:flex">
                <span aria-hidden="true" className="text-fg-muted">/</span>
                <span className="text-xs text-fg">Рулетка</span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {status !== 'authenticated' && (
              <span role="status" className="text-xs font-normal text-fg-muted">
                {healthStatus[health.status]}
              </span>
            )}
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            {status === 'authenticated' && (
              <>
                <ExamSwitcher
                  exams={exams}
                  activeExamId={activeExamId}
                  onSelect={(examId) => {
                    resetExamViewMutations();
                    setRouletteSession(null);
                    setAddTicketsTarget(null);
                    setSelectedExamId(examId);
                    setSelectedTicketId(null);
                    if (shareToken) navigate('/');
                  }}
                />
                <button
                  type="button"
                  onClick={() => setCreateDialogOpen(true)}
                  aria-label="Новый экзамен"
                  className="spring-btn inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-cta px-2.5 py-1 text-xs font-medium text-cta-fg hover:bg-cta-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  <span className="hidden sm:inline">Новый экзамен</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddTicketsTarget(null);
                    setRouletteSession(null);
                    void logout();
                  }}
                  aria-label="Выйти из аккаунта"
                  className="spring-btn inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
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
          resetExamViewMutations();
          setRouletteSession(null);
          setAddTicketsTarget(null);
          setSelectedExamId(created.id);
          setSelectedTicketId(null);
          if (shareToken) navigate('/');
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
      <EditExamDialog
        open={editExamDialogOpen && Boolean(activeExam)}
        exam={examDetailsQuery.data?.exam ?? activeExam}
        isSaving={updateExamMutation.isPending}
        error={updateExamMutation.isError ? updateExamMutation.error.message : null}
        onClose={() => setEditExamDialogOpen(false)}
        onSave={(input) => {
          if (activeExam) {
            updateExamMutation.mutate({ examId: activeExam.id, input });
          }
        }}
      />
      <DeleteTicketDialog
        open={Boolean(ticketPendingDelete)}
        ticketNumber={
          ticketPendingDelete
            ? `#${String(ticketPendingDelete.orderIndex).padStart(2, '0')}`
            : ''
        }
        ticketTitle={ticketPendingDelete?.title ?? ''}
        isDeleting={deleteTicketMutation.isPending}
        error={deleteTicketMutation.isError ? deleteTicketMutation.error.message : null}
        onClose={() => setTicketPendingDelete(null)}
        onConfirm={() => {
          if (ticketPendingDelete) {
            deleteTicketMutation.mutate(ticketPendingDelete.id);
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
