import {
  AppendTicketsResponseSchema,
  type AppendTicketsInput,
  type AppendTicketsResponse,
  type ExamDto,
  type TicketDto,
  type TicketStatus,
} from '@tracker/shared';

export interface ExamDetailsResponse {
  exam: ExamDto;
  tickets: TicketDto[];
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
    | { exam?: ExamDto; tickets?: TicketDto[]; id?: string; title?: string; examDate?: string; userId?: string; createdAt?: string }
    | null;

  const exam = body?.exam ?? (body?.id ? (body as ExamDto) : null);
  if (!exam) {
    throw new Error('Некорректный ответ сервера.');
  }

  const tickets = Array.isArray(body?.tickets)
    ? [...body.tickets].sort((a, b) => a.orderIndex - b.orderIndex)
    : [];

  return { exam, tickets };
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
