import type { ExamDto, TicketDto } from '@tracker/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExamTrackerPage } from './ExamTrackerPage.js';

const exam: ExamDto = {
  id: 'exam-1',
  userId: 'user-1',
  title: 'Матанализ',
  examDate: '2026-12-20',
  createdAt: '2026-12-03T00:00:00.000Z',
};

const tickets: TicketDto[] = [
  {
    id: 't-1',
    examId: 'exam-1',
    orderIndex: 1,
    title: 'Предел последовательности',
    status: 'done',
    updatedAt: '2026-12-03T00:00:00.000Z',
  },
  {
    id: 't-2',
    examId: 'exam-1',
    orderIndex: 2,
    title: 'Теорема Лагранжа',
    status: 'repeat',
    updatedAt: '2026-12-03T00:00:00.000Z',
  },
];

describe('ExamTrackerPage', () => {
  it('renders exam title, progress bar, days badge, filters, and tickets', () => {
    const html = renderToStaticMarkup(
      <ExamTrackerPage exam={exam} tickets={tickets} onStatusChange={() => undefined} />,
    );

    expect(html).toContain('Матанализ');
    expect(html).toContain('2026-12-20');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('50%');
    expect(html).toContain('1/2');
    expect(html).toContain('#01');
    expect(html).toContain('Предел последовательности');
    expect(html).toContain('Готов');
    expect(html).toContain('#02');
    expect(html).toContain('Теорема Лагранжа');
    expect(html).toContain('Повторить');
    expect(html).toContain('Поиск (/)');
  });

  it('renders delete exam button when onDeleteExam is provided', () => {
    const html = renderToStaticMarkup(
      <ExamTrackerPage
        exam={exam}
        tickets={tickets}
        onStatusChange={() => undefined}
        onDeleteExam={() => undefined}
      />,
    );

    expect(html).toContain('Удалить экзамен Матанализ');
    expect(html).toContain('Удалить');
  });
});
