// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ExamDto, TicketDetails, TicketDto } from '@tracker/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoulettePage } from './RoulettePage.js';

const exam: ExamDto = { id: '11111111-1111-4111-8111-111111111111', userId: '22222222-2222-4222-8222-222222222222', title: 'Матанализ', examDate: '2026-12-20', createdAt: '2026-12-01T00:00:00.000Z' };
const tickets: TicketDto[] = (['not_started', 'in_progress', 'repeat', 'done'] as const).map((status, i) => ({
  id: `33333333-3333-4333-8333-33333333333${i}`, examId: exam.id,
  orderIndex: i + 1, title: `Билет ${String.fromCharCode(65 + i)}`, status, updatedAt: exam.createdAt,
}));
const details: TicketDetails = { ...tickets[0]!, notes: 'Секретные заметки A', selfCheckItems: [{ id: '44444444-4444-4444-8444-444444444444', question: 'Проверочный вопрос', answer: 'Скрытый ответ' }] };
let reduced = true;
const clients: QueryClient[] = [];

beforeEach(() => {
  reduced = true;
  vi.spyOn(Math, 'random').mockReturnValue(0);
  vi.stubGlobal('matchMedia', () => ({ matches: reduced, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => { cleanup(); clients.splice(0).forEach(c => c.clear()); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

function renderPage(list = tickets, onRate = vi.fn<(id: string, status: 'done' | 'repeat') => Promise<void>>().mockResolvedValue(undefined)) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  const onBack = vi.fn();
  const result = render(<QueryClientProvider client={client}><RoulettePage exam={exam} tickets={list} accessToken="token" onRate={onRate} onBack={onBack} /></QueryClientProvider>);
  return { ...result, onRate, onBack };
}
const spin = () => fireEvent.click(screen.getByRole('button', { name: 'Крутить барабан' }));
const results = () => screen.getByRole('region', { name: 'Выпавшие билеты' });
const titles = () => within(results()).getAllByRole('heading', { level: 2 }).map(el => el.textContent);
const streak = () => screen.getByRole('status', { name: 'Серия ответов' }).textContent;

describe('RoulettePage', () => {
  it('shows whole-exam chance and does not request material or AI before peek', () => {
    renderPage();
    expect(screen.getByText('Шанс вытянуть готовый: 25%')).toBeTruthy();
    expect(streak()).toContain('0');
    spin();
    expect(titles()).toEqual(['Билет A']);
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByText('Секретные заметки A')).toBeNull();
  });

  it('exhausts the cycle without repeats and only then starts another', () => {
    renderPage(tickets.slice(0, 3));
    spin(); expect(titles()).toEqual(['Билет A']);
    spin(); expect(titles()).toEqual(['Билет B']);
    spin(); expect(titles()).toEqual(['Билет C']);
    expect(screen.getByText(/Все билеты пула уже выпадали/)).toBeTruthy();
    spin(); expect(titles()).toEqual(['Билет A']);
  });

  it('draws a distinct pair, then the final singleton', () => {
    renderPage(tickets.slice(0, 3));
    fireEvent.click(screen.getByRole('radio', { name: '2 билета' }));
    spin(); expect(titles()).toEqual(['Билет A', 'Билет B']);
    spin(); expect(titles()).toEqual(['Билет C']);
    expect(screen.getByText(/В этом цикле остался один билет/)).toBeTruthy();
    spin(); expect(titles()).toEqual(['Билет A', 'Билет B']);
  });

  it('keeps history when the count changes and resets it when the pool changes', () => {
    renderPage();
    spin();
    fireEvent.click(screen.getByRole('radio', { name: '2 билета' }));
    spin(); expect(titles()).toEqual(['Билет B', 'Билет C']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Пул билетов' }), { target: { value: 'repeat' } });
    expect(screen.queryByRole('region', { name: 'Выпавшие билеты' })).toBeNull();
    spin(); expect(titles()).toEqual(['Билет C']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Пул билетов' }), { target: { value: 'unfinished' } });
    spin(); expect(titles()).toEqual(['Билет A', 'Билет B']);
    expect(screen.getByText('Шанс вытянуть готовый: 25%')).toBeTruthy();
  });

  it('handles empty exams and filtered pools without a broken reel', () => {
    const { unmount } = renderPage([]);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Крутить барабан' }).disabled).toBe(true);
    expect(screen.getByText(/Добавьте билеты/)).toBeTruthy();
    unmount();
    renderPage([tickets[3]!]);
    fireEvent.change(screen.getByRole('combobox', { name: 'Пул билетов' }), { target: { value: 'unfinished' } });
    expect(screen.getByText(/В этом пуле нет билетов/)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Крутить барабан' }).disabled).toBe(true);
  });

  it('blocks duplicate spins and settings until the animation ends', () => {
    vi.useFakeTimers(); reduced = false;
    renderPage(); spin();
    expect(screen.queryByRole('region', { name: 'Выпавшие билеты' })).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Крутим…' }).disabled).toBe(true);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Пул билетов' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Крутим…' }));
    act(() => vi.advanceTimersByTime(1800));
    expect(titles()).toEqual(['Билет A']);
    expect(Math.random).toHaveBeenCalledTimes(1);
  });

  it('cancels the animation on unmount', () => {
    vi.useFakeTimers(); reduced = false;
    const { unmount } = renderPage();
    const baseline = vi.getTimerCount();
    spin(); unmount();
    expect(vi.getTimerCount()).toBe(baseline);
  });

  it('changes streak only after success and serializes grades', async () => {
    let resolve!: () => void;
    const onRate = vi.fn<(id: string, status: 'done' | 'repeat') => Promise<void>>(() => new Promise<void>(r => { resolve = r; }));
    renderPage(tickets, onRate);
    fireEvent.click(screen.getByRole('radio', { name: '2 билета' })); spin();
    const cards = within(results()).getAllByRole('article');
    fireEvent.click(within(cards[0]!).getByRole('button', { name: 'Готов' }));
    fireEvent.click(within(cards[0]!).getByRole('button', { name: 'Готов' }));
    expect(onRate).toHaveBeenCalledExactlyOnceWith(tickets[0]!.id, 'done');
    expect(streak()).toContain('0');
    expect(within(cards[1]!).getByRole<HTMLButtonElement>('button', { name: 'Повторить' }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Крутить барабан' }).disabled).toBe(true);
    await act(async () => resolve());
    expect(streak()).toContain('1');
    fireEvent.click(within(cards[0]!).getByRole('button', { name: 'Готов' }));
    expect(onRate).toHaveBeenCalledTimes(1);
    fireEvent.click(within(cards[1]!).getByRole('button', { name: 'Повторить' }));
    await act(async () => resolve());
    expect(streak()).toContain('0');
  });

  it('keeps streak on failure and permits retry', async () => {
    const onRate = vi.fn<(_id: string, _status: 'done' | 'repeat') => Promise<void>>()
      .mockRejectedValueOnce(new Error('Ошибка сохранения')).mockResolvedValue(undefined);
    renderPage(tickets, onRate); spin();
    fireEvent.click(within(results()).getByRole('button', { name: 'Готов' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Ошибка сохранения');
    expect(streak()).toContain('0');
    fireEvent.click(within(results()).getByRole('button', { name: 'Готов' }));
    await waitFor(() => expect(streak()).toContain('1'));
    expect(onRate).toHaveBeenCalledTimes(2);
  });

  it('peeks read-only notes/questions, hides them, and hides new-round material', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(details)));
    renderPage(); spin();
    fireEvent.click(screen.getByRole('button', { name: 'Подсмотреть' }));
    await screen.findByText('Секретные заметки A');
    expect(screen.getByText('Проверочный вопрос')).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith(`/api/tickets/${tickets[0]!.id}`, expect.objectContaining({ headers: { Authorization: 'Bearer token' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Скрыть' }));
    expect(screen.queryByText('Секретные заметки A')).toBeNull();
    spin();
    expect(screen.queryByText('Секретные заметки A')).toBeNull();
    expect(titles()).toEqual(['Билет B']);
  });

  it('retries material loading errors and shows empty material honestly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockResolvedValue(Response.json({ ...details, notes: '', selfCheckItems: [] })));
    renderPage(); spin();
    fireEvent.click(screen.getByRole('button', { name: 'Подсмотреть' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }));
    await screen.findByText('Шпаргалка пока не заполнена.');
    expect(screen.getByText('Вопросов самопроверки пока нет.')).toBeTruthy();
  });

  it('returns on Escape except while editing or another dialog is open', () => {
    const { onBack } = renderPage();
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    expect(onBack).not.toHaveBeenCalled();
    const modal = document.createElement('dialog'); modal.open = true; document.body.append(modal);
    fireEvent.keyDown(window, { key: 'Escape' }); expect(onBack).not.toHaveBeenCalled();
    modal.remove(); fireEvent.keyDown(window, { key: 'Escape' }); expect(onBack).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'К экзамену' })); expect(onBack).toHaveBeenCalledTimes(2);
  });
});
