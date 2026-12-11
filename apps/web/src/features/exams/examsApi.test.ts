import { afterEach, describe, expect, it, vi } from 'vitest';
import { appendTickets } from './examsApi.js';

const examId = '11111111-1111-4111-8111-111111111111';
const ticket = {
  id: '22222222-2222-4222-8222-222222222222',
  examId,
  orderIndex: 7,
  title: 'Предел функции',
  status: 'not_started',
  notes: '',
  selfCheckItems: [],
  updatedAt: '2026-12-10T00:00:00.000Z',
};

afterEach(() => vi.unstubAllGlobals());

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
