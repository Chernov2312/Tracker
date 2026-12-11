// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../test/dialog.js';
import { AddTicketsDialog } from './AddTicketsDialog.js';

const exam = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  title: 'Матанализ',
  examDate: '2026-12-20',
  createdAt: '2026-12-01T00:00:00.000Z',
};
const ticket = {
  id: '33333333-3333-4333-8333-333333333333', examId: exam.id,
  orderIndex: 7, title: 'Предел функции', status: 'not_started',
  notes: '', selfCheckItems: [], updatedAt: '2026-12-10T00:00:00.000Z',
};

function renderDialog() {
  const onClose = vi.fn();
  const onAdded = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AddTicketsDialog exam={exam} lastOrderIndex={6} accessToken="token" onClose={onClose} onAdded={onAdded} />
    </QueryClientProvider>,
  );
  return { onClose, onAdded, user: userEvent.setup() };
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('AddTicketsDialog', () => {
  it('focuses the textarea after opening the native dialog', () => {
    renderDialog();
    expect(document.activeElement).toBe(screen.getByLabelText('Список билетов'));
  });

  it('previews parsed titles as the user types, continuing from the last ticket number', async () => {
    const { user } = renderDialog();
    expect(screen.getByRole('dialog').textContent).toContain('Матанализ');
    await user.click(screen.getByLabelText('Список билетов'));
    await user.paste('Билет №12: Предел функции\r\nВопрос 3) Непрерывность\n*');
    expect(screen.getByText('Распознано: 2')).toBeTruthy();
    const preview = screen.getByRole('list', { name: 'Предпросмотр новых билетов' });
    expect(within(preview).getAllByRole('listitem').map(item => item.textContent))
      .toEqual(['#07Предел функции', '#08Непрерывность']);
  });

  it.each(['   \nБилет №12:\nВопрос 4 -', 'Тема\u0000'])('does not send invalid input %j', async (raw) => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderDialog();
    fireEvent.change(screen.getByLabelText('Список билетов'), { target: { value: raw } });
    fireEvent.submit(screen.getByRole('button', { name: 'Добавить билеты' }).closest('form')!);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByLabelText('Список билетов').getAttribute('aria-invalid')).toBe('true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('prevents duplicate submission and closing while pending, then reports success', async () => {
    let resolve!: (response: Response) => void;
    const fetchMock = vi.fn().mockImplementation(() => new Promise<Response>(r => { resolve = r; }));
    vi.stubGlobal('fetch', fetchMock);
    const { user, onClose, onAdded } = renderDialog();
    await user.type(screen.getByLabelText('Список билетов'), 'Билет №12: Предел функции');
    const form = screen.getByRole('button', { name: 'Добавить билеты' }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Добавляем…' }).disabled).toBe(true);
    expect(screen.getByLabelText<HTMLTextAreaElement>('Список билетов').disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();

    resolve(Response.json({ tickets: [ticket] }, { status: 201 }));
    await waitFor(() => expect(onAdded).toHaveBeenCalledOnce());
    expect(onClose).toHaveBeenCalledOnce();
    const request = fetchMock.mock.calls[0];
    expect(request?.[0]).toBe(`/api/exams/${exam.id}/tickets`);
    expect(JSON.parse(request?.[1].body)).toEqual({ rawTicketsText: 'Билет №12: Предел функции' });
  });

  it('preserves the input after a server error and allows retrying', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockResolvedValueOnce(Response.json({ tickets: [ticket] }, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    const { user, onAdded, onClose } = renderDialog();
    await user.type(screen.getByLabelText('Список билетов'), 'Билет №12: Предел функции');
    await user.click(screen.getByRole('button', { name: 'Добавить билеты' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Не удалось добавить билеты');
    expect(screen.getByLabelText<HTMLTextAreaElement>('Список билетов').value).toBe('Билет №12: Предел функции');
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Добавить билеты' }));
    await waitFor(() => expect(onAdded).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('allows cancelling before sending without making a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { user, onClose } = renderDialog();
    await user.type(screen.getByLabelText('Список билетов'), 'Несохранённый текст');
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
