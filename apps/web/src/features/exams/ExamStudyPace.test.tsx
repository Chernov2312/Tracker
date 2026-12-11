// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ExamDto, TicketDto } from '@tracker/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExamTrackerPage } from './ExamTrackerPage.js';

const exam: ExamDto = {
  id: 'exam', userId: 'user', title: 'Матанализ', examDate: '2026-12-14', createdAt: '2026-12-01T00:00:00.000Z',
};
const tickets: TicketDto[] = Array.from({ length: 10 }, (_, i) => ({
  id: String(i), examId: exam.id, orderIndex: i + 1, title: `Вопрос ${i + 1}`,
  status: i < 3 ? 'done' : 'not_started', updatedAt: exam.createdAt,
}));
const onStatusChange = () => undefined;
const badge = () => screen.getByRole('status', { name: 'Темп подготовки' });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-11T12:00:00'));
});
afterEach(() => { cleanup(); vi.useRealTimers(); document.documentElement.classList.remove('dark'); });

describe('exam study pace', () => {
  it.each(['light', 'dark'])('shows rounded daily pace in the %s theme independently of the filter', theme => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    render(<ExamTrackerPage exam={exam} tickets={tickets} onStatusChange={onStatusChange} />);
    expect(badge().textContent).toContain('~3 бил./день');
    fireEvent.click(screen.getByRole('tab', { name: /^Готов/ }));
    expect(badge().textContent).toContain('~3 бил./день');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'неизвестный вопрос' } });
    expect(badge().textContent).toContain('~3 бил./день');
  });

  it.each(['2026-12-11', '2026-12-10'])('marks the entire remaining workload urgent for exam date %s', examDate => {
    render(<ExamTrackerPage exam={{ ...exam, examDate }} tickets={tickets} onStatusChange={onStatusChange} />);
    expect(badge().textContent).toContain('~7 бил./день');
    expect(badge().getAttribute('title')).toContain('Экзамен сегодня или уже прошёл');
  });

  it('distinguishes an empty exam from completed preparation', () => {
    const { rerender } = render(<ExamTrackerPage exam={exam} tickets={[]} onStatusChange={onStatusChange} />);
    expect(badge().textContent).toBe('Нет билетов');
    const completedTickets = tickets.map(ticket => ({ ...ticket, status: 'done' as const }));
    rerender(<ExamTrackerPage exam={exam} tickets={completedTickets} onStatusChange={onStatusChange} />);
    expect(badge().textContent).toBe('Всё готово');
  });

  it('recalculates after status, date, and ticket-count updates', () => {
    const { rerender } = render(<ExamTrackerPage exam={exam} tickets={tickets} onStatusChange={onStatusChange} />);
    expect(badge().textContent).toContain('~3 бил./день');
    const nextTickets = tickets.map((ticket, i) => ({ ...ticket, status: i < 7 ? 'done' as const : 'not_started' as const }));
    rerender(<ExamTrackerPage exam={exam} tickets={nextTickets} onStatusChange={onStatusChange} />);
    expect(badge().textContent).toContain('~1 бил./день');
    rerender(<ExamTrackerPage exam={{ ...exam, examDate: '2026-12-12' }} tickets={nextTickets} onStatusChange={onStatusChange} />);
    expect(badge().textContent).toContain('~3 бил./день');
    rerender(<ExamTrackerPage exam={{ ...exam, examDate: '2026-12-12' }} tickets={[...nextTickets, { ...tickets[0]!, id: 'new', status: 'repeat' }]} onStatusChange={onStatusChange} />);
    expect(badge().textContent).toContain('~4 бил./день');
  });
});
