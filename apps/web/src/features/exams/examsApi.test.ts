import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appendTickets,
  AuthRequiredError,
  copySharedExam,
  deleteExam,
  deleteTicket,
  disableExamShare,
  enableExamShare,
  fetchAiStatus,
  fetchExamDetails,
  fetchExams,
  fetchSharedExam,
  fetchTicketDetails,
  generateTicketAiNotes,
  generateTicketAiQuestions,
  mapAiErrorMessage,
  parseUpdatedTicketPayload,
  updateExam,
  updateTicket,
  updateTicketStatus,
} from './examsApi.js';

const examId = '11111111-1111-4111-8111-111111111111';
const userId = '33333333-3333-4333-8333-333333333333';
const exam = {
  id: examId,
  userId,
  title: 'Матанализ',
  examDate: '2026-12-20',
  createdAt: '2026-12-01T00:00:00.000Z',
};
const ticket = {
  id: '22222222-2222-4222-8222-222222222222',
  examId,
  orderIndex: 7,
  title: 'Предел функции',
  status: 'not_started' as const,
  notes: '',
  selfCheckItems: [],
  updatedAt: '2026-12-10T00:00:00.000Z',
};
const shareToken = 'public-share-token-1234567890';

afterEach(() => vi.unstubAllGlobals());

describe('examsApi CRUD, AI and sharing', () => {
  it('fetches exams in array, exams, items, 404, and error shapes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json([exam])));
    await expect(fetchExams('tok')).resolves.toEqual([exam]);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ exams: [exam] })));
    await expect(fetchExams('tok')).resolves.toEqual([exam]);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ items: [exam] })));
    await expect(fetchExams('tok')).resolves.toEqual([exam]);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({})));
    await expect(fetchExams('tok')).resolves.toEqual([]);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 })));
    await expect(fetchExams('tok')).resolves.toEqual([]);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 })));
    await expect(fetchExams('tok')).rejects.toThrow('Сессия истекла');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 500 })));
    await expect(fetchExams('tok')).rejects.toThrow('Не удалось загрузить список экзаменов');
  });

  it('fetches exam details, sorts tickets, and handles HTTP errors', async () => {
    const t2 = { ...ticket, id: '44444444-4444-4444-8444-444444444444', orderIndex: 2 };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(Response.json({ exam: { ...exam, shareToken }, tickets: [ticket, t2] })),
    );
    const res = await fetchExamDetails(examId, 'tok');
    expect(res.exam.shareToken).toBe(shareToken);
    expect(res.tickets.map((t) => t.orderIndex)).toEqual([2, 7]);

    for (const [status, msg] of [
      [401, 'Сессия истекла'],
      [403, 'Нет доступа'],
      [404, 'Экзамен не найден'],
      [500, 'Не удалось загрузить данные экзамена'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status })));
      await expect(fetchExamDetails(examId, 'tok')).rejects.toThrow(msg);
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({})));
    await expect(fetchExamDetails(examId, 'tok')).rejects.toThrow('Некорректный ответ сервера');
  });

  it('updates ticket status and full ticket content with error handling', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ ticket })));
    await expect(updateTicketStatus(ticket.id, 'done', 'tok')).resolves.toEqual(ticket);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 })));
    await expect(updateTicketStatus(ticket.id, 'done', 'tok')).rejects.toThrow('Сессия истекла');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({})));
    await expect(updateTicketStatus(ticket.id, 'done', 'tok')).rejects.toThrow('Некорректный ответ сервера');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ ticket })));
    await expect(fetchTicketDetails(ticket.id, 'tok')).resolves.toEqual(ticket);

    for (const [status, msg] of [
      [401, 'Сессия истекла'],
      [404, 'Билет не найден'],
      [500, 'Не удалось загрузить данные билета'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status })));
      await expect(fetchTicketDetails(ticket.id, 'tok')).rejects.toThrow(msg);
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ ticket: {} })));
    await expect(fetchTicketDetails(ticket.id, 'tok')).rejects.toThrow('Некорректный ответ сервера');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ ticket })));
    await expect(updateTicket(ticket.id, { notes: 'abc' }, 'tok')).resolves.toEqual(ticket);

    for (const [status, msg] of [
      [401, 'Сессия истекла'],
      [400, 'Проверьте корректность данных билета'],
      [404, 'Билет не найден'],
      [500, 'Не удалось сохранить изменения билета'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status })));
      await expect(updateTicket(ticket.id, { notes: 'abc' }, 'tok')).rejects.toThrow(msg);
    }

    expect(() => parseUpdatedTicketPayload({})).toThrow('Некорректный ответ сервера');
  });

  it('updates and deletes exams and tickets', async () => {
    const updatedExam = { ...exam, shareToken: null, isShared: false };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(updatedExam)));
    await expect(updateExam(examId, { title: 'Матанализ' }, 'tok')).resolves.toEqual(updatedExam);

    for (const [status, msg] of [
      [401, 'Сессия истекла'],
      [400, 'Проверьте название и дату экзамена'],
      [404, 'Экзамен не найден'],
      [500, 'Не удалось обновить экзамен'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status })));
      await expect(updateExam(examId, { title: 'Матанализ' }, 'tok')).rejects.toThrow(msg);
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({})));
    await expect(updateExam(examId, { title: 'Матанализ' }, 'tok')).rejects.toThrow('Некорректный ответ сервера');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 })));
    await expect(deleteExam(examId, 'tok')).resolves.toBeUndefined();
    for (const [status, msg] of [
      [401, 'Сессия истекла'],
      [404, 'Экзамен не найден'],
      [500, 'Не удалось удалить экзамен'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status })));
      await expect(deleteExam(examId, 'tok')).rejects.toThrow(msg);
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 })));
    await expect(deleteTicket(ticket.id, 'tok')).resolves.toBeUndefined();
    for (const [status, msg] of [
      [401, 'Сессия истекла'],
      [404, 'Билет не найден'],
      [500, 'Не удалось удалить билет'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status })));
      await expect(deleteTicket(ticket.id, 'tok')).rejects.toThrow(msg);
    }
  });

  it('handles AI status, notes/questions generation, and error mapping', async () => {
    expect(mapAiErrorMessage(401)).toContain('Сессия истекла');
    expect(mapAiErrorMessage(400, 'INVALID_INPUT')).toContain('лимит');
    expect(mapAiErrorMessage(404, 'NOT_FOUND')).toContain('Билет не найден');
    expect(mapAiErrorMessage(500)).toContain('Не удалось выполнить AI-генерацию');

    const aiStatus = { enabled: true, provider: 'mock' as const, remainingToday: 19, dailyLimit: 20 };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(aiStatus)));
    await expect(fetchAiStatus('tok')).resolves.toEqual(aiStatus);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 })));
    await expect(fetchAiStatus('tok')).rejects.toThrow('Сессия истекла');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 500 })));
    await expect(fetchAiStatus('tok')).rejects.toThrow('Не удалось проверить статус AI');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({})));
    await expect(fetchAiStatus('tok')).rejects.toThrow('Некорректный ответ сервера');

    const aiResponse = { ticket, remainingToday: 18 };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(aiResponse)));
    await expect(generateTicketAiNotes(ticket.id, 'tok', 'append')).resolves.toEqual(aiResponse);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(aiResponse)));
    await expect(generateTicketAiQuestions(ticket.id, 'tok')).resolves.toEqual(aiResponse);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ code: 'AI_RATE_LIMITED' }, { status: 429 })));
    await expect(generateTicketAiNotes(ticket.id, 'tok')).rejects.toThrow('Дневной лимит');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({})));
    await expect(generateTicketAiQuestions(ticket.id, 'tok')).rejects.toThrow('Некорректный ответ сервера');
  });

  it('handles sharing endpoints (fetch, enable, disable, copy)', async () => {
    const sharedPayload = {
      exam: { title: 'Матанализ', examDate: '2026-12-20', ticketCount: 1 },
      tickets: [{ orderIndex: 1, title: 'Пределы', notes: '', selfCheckItems: [] }],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(sharedPayload)));
    await expect(fetchSharedExam(shareToken)).resolves.toEqual(sharedPayload);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 })));
    await expect(fetchSharedExam(shareToken)).rejects.toThrow('Ссылка недействительна');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 500 })));
    await expect(fetchSharedExam(shareToken)).rejects.toThrow('Не удалось открыть экзамен');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({})));
    await expect(fetchSharedExam(shareToken)).rejects.toThrow('Некорректный ответ сервера');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ shareToken })));
    await expect(enableExamShare(examId, 'tok')).resolves.toBe(shareToken);
    for (const [status, msg] of [
      [401, 'Сессия истекла'],
      [404, 'Экзамен не найден'],
      [500, 'Не удалось включить ссылку'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status })));
      await expect(enableExamShare(examId, 'tok')).rejects.toThrow(msg);
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({})));
    await expect(enableExamShare(examId, 'tok')).rejects.toThrow('Некорректный ответ сервера');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 })));
    await expect(disableExamShare(examId, 'tok')).resolves.toBeUndefined();
    for (const [status, msg] of [
      [401, 'Сессия истекла'],
      [404, 'Экзамен не найден'],
      [500, 'Не удалось выключить ссылку'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status })));
      await expect(disableExamShare(examId, 'tok')).rejects.toThrow(msg);
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ examId })));
    await expect(copySharedExam(shareToken, 'tok')).resolves.toBe(examId);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 })));
    await expect(copySharedExam(shareToken, 'tok')).rejects.toBeInstanceOf(AuthRequiredError);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 })));
    await expect(copySharedExam(shareToken, 'tok')).rejects.toThrow('Ссылка недействительна');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 500 })));
    await expect(copySharedExam(shareToken, 'tok')).rejects.toThrow('Не удалось скопировать экзамен');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({})));
    await expect(copySharedExam(shareToken, 'tok')).rejects.toThrow('Некорректный ответ сервера');
  });
});

describe('appendTickets', () => {
  it('posts the raw text to the existing exam with authorization and validates the shared response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ tickets: [ticket] }, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    const input = { rawTicketsText: 'Билет №12: Предел функции' };
    await expect(appendTickets(examId, input, 'access-token')).resolves.toEqual({ tickets: [ticket] });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(`/api/exams/${examId}/tickets`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer access-token' },
      body: JSON.stringify(input),
    });
  });

  it('encodes the exam id and never sends an empty Bearer token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ tickets: [ticket] }, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await appendTickets('exam/a', { rawTicketsText: 'Тема' }, null);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/exams/exam%2Fa/tickets');
    expect(fetchMock.mock.calls[0]?.[1].headers).toEqual({ 'Content-Type': 'application/json' });
  });

  it.each([
    [400, 'Проверьте список билетов.'],
    [401, 'Сессия истекла. Войдите в аккаунт заново.'],
    [403, 'Нет доступа к этому экзамену.'],
    [404, 'Экзамен не найден.'],
    [413, 'Список слишком большой. Добавьте билеты несколькими частями.'],
    [500, 'Не удалось добавить билеты. Попробуйте ещё раз.'],
  ])('reports an actionable error for HTTP %i', async (status, message) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status })));
    await expect(appendTickets(examId, { rawTicketsText: 'Тема' }, 'token')).rejects.toThrow(message);
  });

  it.each([
    {}, { tickets: [] }, { tickets: [{ title: 'Тема' }] },
    { tickets: [{ ...ticket, status: 'unknown' }] },
  ])('rejects a malformed success response %j', async (body) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body, { status: 201 })));
    await expect(appendTickets(examId, { rawTicketsText: 'Тема' }, 'token'))
      .rejects.toThrow('Некорректный ответ сервера.');
  });

  it('handles a non-JSON success response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 201 })));
    await expect(appendTickets(examId, { rawTicketsText: 'Тема' }, 'token'))
      .rejects.toThrow('Некорректный ответ сервера.');
  });

  it('reports a network failure without exposing the underlying technical error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(appendTickets(examId, { rawTicketsText: 'Тема' }, 'token'))
      .rejects.toThrow('Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.');
  });
});
