import {
  AppendTicketsResponseSchema,
  type AppendTicketsInput,
  type AppendTicketsResponse,
  type AiStatusResponse,
  AiStatusResponseSchema,
  type AiTicketResponse,
  AiTicketResponseSchema,
  CopySharedExamResponseSchema,
  type ExamDto,
  type SharedExamResponse,
  SharedExamResponseSchema,
  ShareTokenResponseSchema,
  type TicketDetails,
  TicketDetailsSchema,
  type TicketDto,
  TicketDtoSchema,
  type TicketStatus,
  type UpdateExamInput,
  type UpdateExamResponse,
  UpdateExamResponseSchema,
  type UpdateTicketInput,
} from '@tracker/shared';

export interface ExamDetailsResponse {
  exam: ExamDto & { shareToken: string | null };
  tickets: TicketDto[];
}

export class AuthRequiredError extends Error {
  constructor() {
    super('Войдите, чтобы скопировать экзамен.');
    this.name = 'AuthRequiredError';
  }
}

function authHeaders(accessToken: string | null, includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

export async function fetchExams(accessToken: string | null, signal?: AbortSignal): Promise<ExamDto[]> {
  const response = await fetch('/api/exams', {
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
    signal,
  });

  if (response.status === 404) {
    return [];
  }
  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (!response.ok) {
    throw new Error('Не удалось загрузить список экзаменов.');
  }

  const body = (await response.json().catch(() => null)) as
    | ExamDto[]
    | { exams?: ExamDto[]; items?: ExamDto[] }
    | null;

  if (Array.isArray(body)) {
    return body;
  }
  if (body && Array.isArray(body.exams)) {
    return body.exams;
  }
  if (body && Array.isArray(body.items)) {
    return body.items;
  }
  return [];
}

export async function fetchExamDetails(
  examId: string,
  accessToken: string | null,
  signal?: AbortSignal,
): Promise<ExamDetailsResponse> {
  const response = await fetch(`/api/exams/${encodeURIComponent(examId)}`, {
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
    signal,
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (response.status === 403) {
    throw new Error('Нет доступа к этому экзамену.');
  }
  if (response.status === 404) {
    throw new Error('Экзамен не найден.');
  }
  if (!response.ok) {
    throw new Error('Не удалось загрузить данные экзамена.');
  }

  const body = (await response.json().catch(() => null)) as
    | {
        exam?: ExamDto & { shareToken?: string | null };
        tickets?: TicketDto[];
        id?: string;
        title?: string;
        examDate?: string;
        userId?: string;
        createdAt?: string;
        shareToken?: string | null;
      }
    | null;

  const exam = body?.exam ?? (body?.id ? (body as ExamDto & { shareToken?: string | null }) : null);
  if (!exam) {
    throw new Error('Некорректный ответ сервера.');
  }

  const tickets = Array.isArray(body?.tickets)
    ? [...body.tickets].sort((a, b) => a.orderIndex - b.orderIndex)
    : [];
  const shareToken = exam.shareToken ?? null;

  return { exam: { ...exam, shareToken }, tickets };
}

export async function updateTicketStatus(
  ticketId: string,
  status: TicketStatus,
  accessToken: string | null,
): Promise<TicketDto> {
  const response = await fetch(`/api/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: authHeaders(accessToken, true),
    body: JSON.stringify({ status }),
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (!response.ok) {
    throw new Error('Не удалось обновить статус билета.');
  }

  const body = (await response.json().catch(() => null)) as
    | { ticket?: TicketDto; id?: string }
    | null;

  const ticket = body?.ticket ?? (body?.id ? (body as TicketDto) : null);
  if (!ticket) {
    throw new Error('Некорректный ответ сервера.');
  }

  return ticket;
}

export async function appendTickets(
  examId: string,
  input: AppendTicketsInput,
  accessToken: string | null,
): Promise<AppendTicketsResponse> {
  const response = await fetch(`/api/exams/${encodeURIComponent(examId)}/tickets`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders(accessToken, true),
    body: JSON.stringify(input),
  }).catch(() => {
    throw new Error('Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.');
  });

  if (!response.ok) {
    const messages: Record<number, string> = {
      400: 'Проверьте список билетов.',
      401: 'Сессия истекла. Войдите в аккаунт заново.',
      403: 'Нет доступа к этому экзамену.',
      404: 'Экзамен не найден.',
      413: 'Список слишком большой. Добавьте билеты несколькими частями.',
    };
    throw new Error(messages[response.status] ?? 'Не удалось добавить билеты. Попробуйте ещё раз.');
  }

  const parsed = AppendTicketsResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new Error('Некорректный ответ сервера.');
  }
  return parsed.data;
}

export async function fetchTicketDetails(
  ticketId: string,
  accessToken: string | null,
  signal?: AbortSignal,
): Promise<TicketDetails> {
  const response = await fetch(`/api/tickets/${encodeURIComponent(ticketId)}`, {
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
    signal,
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (response.status === 404) {
    throw new Error('Билет не найден.');
  }
  if (!response.ok) {
    throw new Error('Не удалось загрузить данные билета.');
  }

  const body = (await response.json().catch(() => null)) as { ticket?: unknown } | unknown;
  const candidate =
    body && typeof body === 'object' && 'ticket' in body
      ? (body as { ticket: unknown }).ticket
      : body;
  const parsed = TicketDetailsSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new Error('Некорректный ответ сервера.');
  }

  return parsed.data;
}

export type UpdatedTicketResult = TicketDetails | TicketDto;

export function isTicketDetails(ticket: UpdatedTicketResult): ticket is TicketDetails {
  return 'notes' in ticket && 'selfCheckItems' in ticket;
}

export function parseUpdatedTicketPayload(body: unknown): UpdatedTicketResult {
  const candidate =
    body && typeof body === 'object' && 'ticket' in body
      ? (body as { ticket: unknown }).ticket
      : body;

  const fullParsed = TicketDetailsSchema.safeParse(candidate);
  if (fullParsed.success) {
    return fullParsed.data;
  }

  const dtoParsed = TicketDtoSchema.safeParse(candidate);
  if (dtoParsed.success) {
    return dtoParsed.data;
  }

  throw new Error('Некорректный ответ сервера.');
}

export async function updateTicket(
  ticketId: string,
  input: UpdateTicketInput,
  accessToken: string | null,
): Promise<UpdatedTicketResult> {
  const response = await fetch(`/api/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: authHeaders(accessToken, true),
    body: JSON.stringify(input),
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (response.status === 400) {
    throw new Error('Проверьте корректность данных билета.');
  }
  if (response.status === 404) {
    throw new Error('Билет не найден.');
  }
  if (!response.ok) {
    throw new Error('Не удалось сохранить изменения билета.');
  }

  const body = await response.json().catch(() => null);
  return parseUpdatedTicketPayload(body);
}

export async function deleteExam(examId: string, accessToken: string | null): Promise<void> {
  const response = await fetch(`/api/exams/${encodeURIComponent(examId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (response.status === 404) {
    throw new Error('Экзамен не найден или уже удалён.');
  }
  if (!response.ok) {
    throw new Error('Не удалось удалить экзамен.');
  }
}

export async function updateExam(
  examId: string,
  input: UpdateExamInput,
  accessToken: string | null,
): Promise<UpdateExamResponse> {
  const response = await fetch(`/api/exams/${encodeURIComponent(examId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: authHeaders(accessToken, true),
    body: JSON.stringify(input),
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (response.status === 400) {
    throw new Error('Проверьте название и дату экзамена.');
  }
  if (response.status === 404) {
    throw new Error('Экзамен не найден.');
  }
  if (!response.ok) {
    throw new Error('Не удалось обновить экзамен.');
  }

  const body = await response.json().catch(() => null);
  const parsed = UpdateExamResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error('Некорректный ответ сервера.');
  }

  return parsed.data;
}

export async function deleteTicket(ticketId: string, accessToken: string | null): Promise<void> {
  const response = await fetch(`/api/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (response.status === 404) {
    throw new Error('Билет не найден или уже удалён.');
  }
  if (!response.ok) {
    throw new Error('Не удалось удалить билет.');
  }
}

export function mapAiErrorMessage(status: number, code?: string): string {
  if (status === 401) {
    return 'Сессия истекла. Войдите в аккаунт заново.';
  }
  if (status === 503 || code === 'AI_DISABLED') {
    return 'AI-помощник сейчас отключён на сервере.';
  }
  if (status === 429 || code === 'AI_RATE_LIMITED') {
    return 'Дневной лимит AI-запросов исчерпан. Попробуйте снова завтра.';
  }
  if (status === 502 || code === 'AI_UPSTREAM_ERROR') {
    return 'AI-сервис временно не отвечает. Попробуйте повторить позже.';
  }
  if (status === 400 || code === 'INVALID_INPUT') {
    return 'Невозможно выполнить AI-генерацию для этого билета (проверьте лимит пунктов).';
  }
  if (status === 404 || code === 'NOT_FOUND') {
    return 'Билет не найден.';
  }
  return 'Не удалось выполнить AI-генерацию. Попробуйте ещё раз.';
}

export async function fetchAiStatus(
  accessToken: string | null,
  signal?: AbortSignal,
): Promise<AiStatusResponse> {
  const response = await fetch('/api/ai/status', {
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
    signal,
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (!response.ok) {
    throw new Error('Не удалось проверить статус AI-помощника.');
  }

  const body = await response.json().catch(() => null);
  const parsed = AiStatusResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error('Некорректный ответ сервера.');
  }

  return parsed.data;
}

async function handleAiGenerationResponse(response: Response): Promise<AiTicketResponse> {
  const body = (await response.json().catch(() => null)) as { code?: string } | null;

  if (!response.ok) {
    throw new Error(mapAiErrorMessage(response.status, body?.code));
  }

  const parsed = AiTicketResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error('Некорректный ответ сервера.');
  }

  return parsed.data;
}

export async function generateTicketAiNotes(
  ticketId: string,
  accessToken: string | null,
  mode: 'replace' | 'append' = 'replace',
): Promise<AiTicketResponse> {
  const response = await fetch(`/api/tickets/${encodeURIComponent(ticketId)}/ai/notes`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders(accessToken, true),
    body: JSON.stringify({ mode }),
  });

  return handleAiGenerationResponse(response);
}

export async function fetchSharedExam(token: string, signal?: AbortSignal): Promise<SharedExamResponse> {
  const response = await fetch(`/api/share/${encodeURIComponent(token)}`, {
    credentials: 'same-origin',
    signal,
  });

  if (response.status === 404) {
    throw new Error('Ссылка недействительна или доступ закрыт.');
  }
  if (!response.ok) {
    throw new Error('Не удалось открыть экзамен по ссылке.');
  }

  const parsed = SharedExamResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new Error('Некорректный ответ сервера.');
  }

  return parsed.data;
}

export async function enableExamShare(examId: string, accessToken: string | null): Promise<string> {
  const response = await fetch(`/api/exams/${encodeURIComponent(examId)}/share`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (response.status === 404) {
    throw new Error('Экзамен не найден.');
  }
  if (!response.ok) {
    throw new Error('Не удалось включить ссылку.');
  }

  const parsed = ShareTokenResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new Error('Некорректный ответ сервера.');
  }

  return parsed.data.shareToken;
}

export async function disableExamShare(examId: string, accessToken: string | null): Promise<void> {
  const response = await fetch(`/api/exams/${encodeURIComponent(examId)}/share`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
  });

  if (response.status === 401) {
    throw new Error('Сессия истекла. Войдите в аккаунт заново.');
  }
  if (response.status === 404) {
    throw new Error('Экзамен не найден.');
  }
  if (!response.ok) {
    throw new Error('Не удалось выключить ссылку.');
  }
}

export async function copySharedExam(token: string, accessToken: string | null): Promise<string> {
  const response = await fetch(`/api/share/${encodeURIComponent(token)}/copy`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
  });

  if (response.status === 401) {
    throw new AuthRequiredError();
  }
  if (response.status === 404) {
    throw new Error('Ссылка недействительна или доступ закрыт.');
  }
  if (!response.ok) {
    throw new Error('Не удалось скопировать экзамен.');
  }

  const parsed = CopySharedExamResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new Error('Некорректный ответ сервера.');
  }

  return parsed.data.examId;
}

export async function generateTicketAiQuestions(
  ticketId: string,
  accessToken: string | null,
): Promise<AiTicketResponse> {
  const response = await fetch(`/api/tickets/${encodeURIComponent(ticketId)}/ai/questions`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: authHeaders(accessToken),
  });

  return handleAiGenerationResponse(response);
}
