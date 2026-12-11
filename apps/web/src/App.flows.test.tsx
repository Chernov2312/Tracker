// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ExamDto, TicketDto, UserDto } from '@tracker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.js';
import './test/dialog.js';

const user: UserDto = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'student@example.com',
  createdAt: '2026-12-01T12:00:00.000Z',
};
const session = { accessToken: 'test-token', user };
const exam: ExamDto = {
  id: '22222222-2222-4222-8222-222222222222',
  userId: user.id,
  title: 'Матанализ',
  examDate: '2099-12-20',
  createdAt: user.createdAt,
};
const ticket: TicketDto = {
  id: '33333333-3333-4333-8333-333333333333',
  examId: exam.id,
  orderIndex: 1,
  title: 'Предел последовательности',
  status: 'not_started',
  updatedAt: user.createdAt,
};

type Handler = (init?: RequestInit) => Response;

function renderApp(handlers: Record<string, Handler>) {
  const routes: Record<string, Handler> = {
    'GET /api/health': () => Response.json({ ok: true }),
    'POST /api/auth/refresh': () => new Response(null, { status: 401 }),
    'GET /api/auth/me': () => Response.json({ user }),
    'GET /api/exams': () => Response.json({ exams: [] }),
    ...handlers,
  };
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (url, init) => {
    const request = `${init?.method ?? 'GET'} ${String(url)}`;
    const handler = routes[request];
    if (!handler) throw new Error(`Unexpected request: ${request}`);
    return handler(init);
  }));

  window.history.replaceState(null, '', '/');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><App /></QueryClientProvider>);
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App user flows', () => {
  it('lets a student retry a rejected login, then sign out of the tracker', async () => {
    const login = vi.fn<Handler>()
      .mockReturnValueOnce(Response.json({ code: 'INVALID_CREDENTIALS' }, { status: 401 }))
      .mockReturnValueOnce(Response.json(session));
    const logout = vi.fn<Handler>(() => new Response(null, { status: 204 }));
    renderApp({ 'POST /api/auth/login': login, 'POST /api/auth/logout': logout });

    await screen.findByRole('heading', { name: 'Вход' });
    fill('Электронная почта', user.email);
    fill('Пароль', 'wrong-password');
    click('Войти');
    expect((await screen.findByRole('alert')).textContent).toContain('Неверная электронная почта или пароль');

    fill('Пароль', 'valid-password');
    click('Войти');
    await screen.findByRole('heading', { name: `Добро пожаловать, ${user.email}` });
    expect(login).toHaveBeenLastCalledWith(expect.objectContaining({
      body: JSON.stringify({ email: user.email, password: 'valid-password' }),
    }));
    expect(window.location.pathname).toBe('/');

    click('Выйти из аккаунта');
    await screen.findByRole('heading', { name: 'Вход' });
    expect(logout).toHaveBeenCalledWith(expect.objectContaining({
      headers: { Authorization: `Bearer ${session.accessToken}` },
    }));
  });

  it('validates password confirmation and opens the tracker after registration', async () => {
    const register = vi.fn<Handler>(() => Response.json(session, { status: 201 }));
    renderApp({ 'POST /api/auth/register': register });

    fireEvent.click(await screen.findByRole('link', { name: 'Зарегистрироваться' }));
    fill('Электронная почта', user.email);
    fill('Пароль', 'valid-password');
    fill('Повторите пароль', 'wrong-password');
    click('Создать аккаунт');
    expect(screen.getByLabelText('Повторите пароль').getAttribute('aria-invalid')).toBe('true');
    expect(register).not.toHaveBeenCalled();

    fill('Повторите пароль', 'valid-password');
    click('Создать аккаунт');
    await screen.findByRole('heading', { name: `Добро пожаловать, ${user.email}` });
    expect(register).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe('/');
  });

  it('restores a session and refreshes the exam list after creation and deletion', async () => {
    let exams: ExamDto[] = [];
    const create = vi.fn<Handler>(() => {
      exams = [exam];
      return Response.json({ exam }, { status: 201 });
    });
    const remove = vi.fn<Handler>(() => {
      exams = [];
      return new Response(null, { status: 204 });
    });
    renderApp({
      'POST /api/auth/refresh': () => Response.json({ accessToken: session.accessToken }),
      'GET /api/exams': () => Response.json({ exams }),
      'POST /api/exams': create,
      [`GET /api/exams/${exam.id}`]: () => Response.json({ exam, tickets: [ticket] }),
      [`DELETE /api/exams/${exam.id}`]: remove,
    });

    await screen.findByRole('heading', { name: `Добро пожаловать, ${user.email}` });
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Новый экзамен' }));
    click('Создать экзамен');
    expect(screen.getByText('Введите название предмета')).toBeTruthy();
    expect(create).not.toHaveBeenCalled();

    fill('Предмет', exam.title);
    fill('Дата сдачи', exam.examDate);
    fill('Список билетов', `1. ${ticket.title}`);
    expect(screen.getByText('Распознано: 1')).toBeTruthy();
    click('Создать экзамен');
    const deleteExam = await screen.findByRole('button', { name: `Удалить экзамен ${exam.title}` });
    expect(screen.getByText(ticket.title)).toBeTruthy();
    expect(create).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(deleteExam);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(remove).not.toHaveBeenCalled();

    fireEvent.click(deleteExam);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Удалить' }));
    await screen.findByText(/У вас пока нет экзаменов/);
    expect(remove).toHaveBeenCalledOnce();
  });

  it('rolls back a rejected ticket status change and updates progress on retry', async () => {
    let currentTicket = ticket;
    const update = vi.fn<Handler>()
      .mockReturnValueOnce(new Response(null, { status: 500 }))
      .mockImplementationOnce(() => {
        currentTicket = { ...ticket, status: 'done' };
        return Response.json({ ticket: currentTicket });
      });
    renderApp({
      'POST /api/auth/refresh': () => Response.json({ accessToken: session.accessToken }),
      'GET /api/exams': () => Response.json([exam]),
      [`GET /api/exams/${exam.id}`]: () => Response.json({ exam, tickets: [currentTicket] }),
      [`PATCH /api/tickets/${ticket.id}`]: update,
    });

    await screen.findByText(ticket.title);
    const progress = screen.getByRole('progressbar');
    expect(progress.getAttribute('aria-valuenow')).toBe('0');
    click('Не начат');
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Готов' }));
    await screen.findByText('Не удалось обновить статус билета.');
    expect(progress.getAttribute('aria-valuenow')).toBe('0');

    click('Не начат');
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Готов' }));
    await waitFor(() => expect(progress.getAttribute('aria-valuenow')).toBe('100'));
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ body: JSON.stringify({ status: 'done' }) }));
  });
});
