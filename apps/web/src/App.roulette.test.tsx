// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ExamDto, TicketDto } from '@tracker/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.js';
import './test/dialog.js';

const user = { id: '11111111-1111-4111-8111-111111111111', email: 'student@nsu.ru', createdAt: '2026-12-01T00:00:00.000Z' };
const otherUser = { ...user, id: '99999999-9999-4999-8999-999999999999', email: 'other@nsu.ru' };
const exam: ExamDto = { id: '22222222-2222-4222-8222-222222222222', userId: user.id, title: 'Матанализ', examDate: '2099-12-20', createdAt: user.createdAt };
const otherExam = { ...exam, id: '77777777-7777-4777-8777-777777777777', userId: otherUser.id, title: 'Физика' };
const ticket: TicketDto = { id: '33333333-3333-4333-8333-333333333333', examId: exam.id, orderIndex: 1, title: 'Первый билет', status: 'not_started', updatedAt: user.createdAt };
const otherTicket = { ...ticket, id: '88888888-8888-4888-8888-888888888888', examId: otherExam.id, title: 'Билет физики' };
const clients: QueryClient[] = [];

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  window.history.replaceState(null, '', '/');
});
afterEach(() => { cleanup(); clients.splice(0).forEach(c => c.clear()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function renderWorkspace({ pending = false, failFirst = false } = {}) {
  let list = [ticket, { ...ticket, id: '44444444-4444-4444-8444-444444444444', orderIndex: 2, title: 'Второй билет' }];
  let resolvePatch!: () => void;
  let attempts = 0;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/health') return Response.json({ ok: true });
    if (url === '/api/auth/refresh') return Response.json({ accessToken: 'token-a' });
    if (url === '/api/auth/me') return Response.json({ user });
    if (url === '/api/auth/logout') return new Response(null, { status: 204 });
    if (url === '/api/auth/login') return Response.json({ accessToken: 'token-b', user: otherUser });
    if (url === '/api/ai/status') return Response.json({ enabled: false, provider: 'disabled', remainingToday: 0, dailyLimit: 0 });
    if (url === '/api/exams') {
      const token = (init?.headers as Record<string, string>)?.Authorization;
      return Response.json({ exams: token === 'Bearer token-b' ? [otherExam] : [exam, otherExam] });
    }
    if (url === `/api/exams/${exam.id}`) return Response.json({ exam, tickets: list });
    if (url === `/api/exams/${otherExam.id}`) return Response.json({ exam: otherExam, tickets: [otherTicket] });
    if (url.startsWith('/api/tickets/') && init?.method === 'PATCH') {
      attempts++;
      if (failFirst && attempts === 1) return new Response('', { status: 500 });
      const finish = () => {
        const status = JSON.parse(String(init.body)).status;
        list = list.map(t => `/api/tickets/${t.id}` === url ? { ...t, status } : t);
        return Response.json({ ticket: list.find(t => `/api/tickets/${t.id}` === url) });
      };
      return pending ? new Promise<Response>(resolve => { resolvePatch = () => resolve(finish()); }) : finish();
    }
    throw new Error(`Unexpected request: ${init?.method ?? 'GET'} ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><App initialPath="/" /></QueryClientProvider>);
  return { client, fetchMock, resolvePatch: () => resolvePatch() };
}
async function openRoulette() {
  fireEvent.click(await screen.findByRole('button', { name: 'Рулетка билетов' }));
  await screen.findByRole('heading', { name: 'Рулетка билетов' });
}
function spinAndGrade() {
  fireEvent.click(screen.getByRole('button', { name: 'Крутить барабан' }));
  const result = screen.getByRole('region', { name: 'Выпавшие билеты' });
  fireEvent.click(within(result).getByRole('button', { name: 'Готов' }));
}

describe('app roulette flow', () => {
  it('opens, rates through the API, updates progress, and starts a fresh session on re-entry', async () => {
    const { fetchMock } = renderWorkspace();
    await openRoulette();
    spinAndGrade();
    await waitFor(() => expect(screen.getByRole('status', { name: 'Серия ответов' }).textContent).toContain('1'));
    expect(screen.getByText('Шанс вытянуть готовый: 50%')).toBeTruthy();
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(patch?.[0]).toBe(`/api/tickets/${ticket.id}`);
    expect(patch?.[1]).toMatchObject({ headers: { Authorization: 'Bearer token-a' }, body: JSON.stringify({ status: 'done' }) });
    fireEvent.click(screen.getByRole('button', { name: 'К экзамену' }));
    await screen.findByRole('progressbar');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');
    await openRoulette();
    expect(screen.getByRole('status', { name: 'Серия ответов' }).textContent).toContain('0');
    expect(screen.queryByRole('region', { name: 'Выпавшие билеты' })).toBeNull();
    expect(fetchMock.mock.calls.some(([url, init]) => url.includes('/ai/') && init?.method === 'POST')).toBe(false);
  });

  it('rolls progress back on error and permits saving again', async () => {
    renderWorkspace({ failFirst: true });
    await openRoulette(); spinAndGrade();
    await screen.findByRole('alert');
    expect(screen.getByRole('status', { name: 'Серия ответов' }).textContent).toContain('0');
    expect(screen.getByText('Шанс вытянуть готовый: 0%')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('region', { name: 'Выпавшие билеты' })).getByRole('button', { name: 'Готов' }));
    await waitFor(() => expect(screen.getByRole('status', { name: 'Серия ответов' }).textContent).toContain('1'));
  });

  it('isolates an old pending grade after switching exams', async () => {
    const { client, resolvePatch } = renderWorkspace({ pending: true });
    await openRoulette(); spinAndGrade();
    await screen.findByText('Сохраняем оценку…');
    fireEvent.click(screen.getByRole('button', { name: 'Предметы' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Физика' }));
    await screen.findByRole('heading', { name: 'Физика' });
    await openRoulette();
    await act(async () => resolvePatch());
    await waitFor(() => expect(client.getQueryState(['exam', exam.id, 'token-a'])?.isInvalidated).toBe(true));
    expect(screen.getByRole('status', { name: 'Серия ответов' }).textContent).toContain('0');
    expect(screen.getByText('Шанс вытянуть готовый: 0%')).toBeTruthy();
    expect(client.getQueryData<{ tickets: TicketDto[] }>(['exam', otherExam.id, 'token-a'])?.tickets).toEqual([otherTicket]);
  });

  it('isolates an old pending grade after logout and login as another user', async () => {
    const { resolvePatch } = renderWorkspace({ pending: true });
    await openRoulette(); spinAndGrade();
    await screen.findByText('Сохраняем оценку…');
    fireEvent.click(screen.getByRole('button', { name: 'Выйти из аккаунта' }));
    await screen.findByRole('heading', { name: 'Вход' });
    fireEvent.change(document.getElementById('login-email')!, { target: { value: otherUser.email } });
    fireEvent.change(document.getElementById('login-password')!, { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Войти' }));
    await screen.findByRole('heading', { name: 'Физика' });
    await openRoulette();
    await act(async () => resolvePatch());
    expect(screen.getByRole('status', { name: 'Серия ответов' }).textContent).toContain('0');
    expect(screen.getByText('Шанс вытянуть готовый: 0%')).toBeTruthy();
  });

  it('returns on Escape and restores the trigger focus', async () => {
    renderWorkspace();
    await openRoulette();
    fireEvent.keyDown(window, { key: 'Escape' });
    const trigger = await screen.findByRole('button', { name: 'Рулетка билетов' });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('clears a failed roulette rating error when returning to the exam page', async () => {
    renderWorkspace({ failFirst: true });
    await openRoulette();
    spinAndGrade();
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'К экзамену' }));
    await screen.findByRole('button', { name: 'Рулетка билетов' });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
