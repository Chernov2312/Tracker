// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ExamDto, TicketDto } from '@tracker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './test/dialog.js';
import { App } from './App.js';

const user = {
  id: '11111111-1111-4111-8111-111111111111', email: 'student@nsu.ru', createdAt: '2026-12-01T00:00:00.000Z',
};
const exam: ExamDto = {
  id: '22222222-2222-4222-8222-222222222222', userId: user.id,
  title: 'Матанализ', examDate: '2026-12-20', createdAt: user.createdAt,
};
const otherExam = { ...exam, id: '33333333-3333-4333-8333-333333333333', title: 'Физика' };
const ticket: TicketDto = {
  id: '44444444-4444-4444-8444-444444444444', examId: exam.id,
  orderIndex: 1, title: 'Изученный билет', status: 'done', updatedAt: user.createdAt,
};
const addedTicket = {
  ...ticket, id: '66666666-6666-4666-8666-666666666666', orderIndex: 7,
  title: 'Новый вопрос', status: 'not_started', notes: '', selfCheckItems: [],
};

function renderWorkspace({ pending = false, empty = false } = {}) {
  let tickets = empty ? [] : [ticket, { ...ticket, id: '55555555-5555-4555-8555-555555555555', orderIndex: 6, title: 'Ещё один билет' }];
  let completePost!: () => void;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/health') return Response.json({ ok: true });
    if (url === '/api/auth/refresh') return Response.json({ accessToken: 'token' });
    if (url === '/api/auth/me') return Response.json({ user });
    if (url === '/api/ai/status') return Response.json({ enabled: false, provider: 'disabled', remainingToday: 0, dailyLimit: 0 });
    if (url === '/api/auth/logout') return new Response(null, { status: 204 });
    if (url === '/api/exams') return Response.json({ exams: [exam, otherExam] });
    if (url === `/api/exams/${exam.id}/tickets` && init?.method === 'POST') {
      const finish = () => {
        const added = { ...addedTicket, status: 'not_started' as const, orderIndex: tickets.reduce((max, t) => Math.max(max, t.orderIndex), 0) + 1 };
        tickets = [...tickets, added];
        return Response.json({ tickets: [added] }, { status: 201 });
      };
      return pending ? new Promise<Response>(resolve => { completePost = () => resolve(finish()); }) : finish();
    }
    if (url === `/api/exams/${exam.id}`) return Response.json({ exam, tickets });
    if (url === `/api/exams/${otherExam.id}`) {
      return Response.json({ exam: otherExam, tickets: [{ ...ticket, examId: otherExam.id }] });
    }
    throw new Error(`Unexpected request: ${init?.method ?? 'GET'} ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><App initialPath="/" /></QueryClientProvider>);
  return { fetchMock, client, user: userEvent.setup(), completePost: () => completePost() };
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('app ticket append flow', () => {
  it('adds tickets to the existing exam and refreshes the list and progress independently of the filter', async () => {
    const { user, fetchMock } = renderWorkspace();
    await screen.findByText('Изученный билет');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
    await user.click(screen.getByRole('tab', { name: /^Готов/ }));
    await user.click(screen.getByRole('button', { name: 'Добавить билеты' }));
    await user.type(screen.getByLabelText('Список билетов'), 'Вопрос 42) Новый вопрос');
    expect(screen.getByText('#07')).toBeTruthy();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Добавить билеты' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('67'));
    expect(screen.queryByText('Новый вопрос')).toBeNull();
    await user.click(screen.getByRole('tab', { name: /^Все/ }));
    expect(screen.getByText('Новый вопрос')).toBeTruthy();
    expect(screen.getByText('2/3')).toBeTruthy();
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST' && !String(init?.body).includes('password'));
    expect(posts.filter(([url]) => url.includes('/exams'))).toHaveLength(1);
    expect(posts.find(([url]) => url.includes('/exams'))?.[0]).toBe(`/api/exams/${exam.id}/tickets`);
  });

  it('discards the draft when the modal is closed and opened again', async () => {
    const { user } = renderWorkspace();
    await screen.findByText('Изученный билет');
    await user.click(screen.getByRole('button', { name: 'Добавить билеты' }));
    await user.type(screen.getByLabelText('Список билетов'), 'Черновик');
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Добавить билеты' }));
    await user.click(screen.getByRole('button', { name: 'Добавить билеты' }));
    expect(screen.getByLabelText<HTMLTextAreaElement>('Список билетов').value).toBe('');
  });

  it('can add the first ticket to an existing empty exam', async () => {
    const { user } = renderWorkspace({ empty: true });
    await screen.findByText('В этом экзамене пока нет билетов.');
    await user.click(screen.getByRole('button', { name: 'Добавить билеты' }));
    await user.type(screen.getByLabelText('Список билетов'), 'Новый вопрос');
    expect(screen.getByText('#01')).toBeTruthy();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Добавить билеты' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await screen.findByText('0/1');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
    expect(screen.getByText('Новый вопрос')).toBeTruthy();
  });

  it('closes the draft when the account logs out', async () => {
    const { user } = renderWorkspace();
    await screen.findByText('Изученный билет');
    await user.click(screen.getByRole('button', { name: 'Добавить билеты' }));
    await user.type(screen.getByLabelText('Список билетов'), 'Черновик');
    // Simulate session termination from outside the modal.
    fireEvent.click(screen.getByRole('button', { name: 'Выйти из аккаунта' }));
    await screen.findByRole('heading', { name: 'Вход' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByDisplayValue('Черновик')).toBeNull();
  });

  it('does not close a new exam dialog or overwrite its cache when an old request finishes', async () => {
    const { user, client, completePost } = renderWorkspace({ pending: true });
    await screen.findByText('Изученный билет');
    await user.click(screen.getByRole('button', { name: 'Добавить билеты' }));
    await user.type(screen.getByLabelText('Список билетов'), 'Вопрос 42) Новый вопрос');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Добавить билеты' }));
    await screen.findByRole('button', { name: 'Добавляем…' });

    // Simulate an external active-exam change while a POST is in flight.
    fireEvent.click(screen.getByRole('button', { name: 'Предметы' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Физика' }));
    await screen.findByRole('heading', { name: 'Физика' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Добавить билеты' }));
    expect(screen.getByLabelText<HTMLTextAreaElement>('Список билетов').value).toBe('');

    await act(async () => { completePost(); });
    await waitFor(() => expect(client.getQueryState(['exam', exam.id, 'token'])?.isInvalidated).toBe(true));
    expect(screen.getByRole('dialog').textContent).toContain('Физика');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
    expect(client.getQueryData<{ tickets: TicketDto[] }>(['exam', otherExam.id, 'token'])?.tickets).toHaveLength(1);
  });
});
