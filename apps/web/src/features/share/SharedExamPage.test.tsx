import type { SharedExamResponse } from '@tracker/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SharedExamPage } from './SharedExamPage.js';

const shared: SharedExamResponse = {
  exam: { title: 'Матанализ', examDate: '2027-01-15', ticketCount: 1 },
  tickets: [
    {
      orderIndex: 1,
      title: 'Пределы',
      notes: '# План',
      selfCheckItems: [{ id: '11111111-1111-4111-8111-111111111111', question: 'Что такое предел?', answer: 'Значение.' }],
    },
  ],
};

describe('SharedExamPage', () => {
  it('shows the exam, tickets, and the copy action without owner statuses', () => {
    const html = renderToStaticMarkup(
      <SharedExamPage exam={shared} isLoading={false} error={null} isCopying={false} copyError={null} onCopy={() => undefined} />,
    );

    expect(html).toContain('Матанализ');
    expect(html).toContain('2027-01-15');
    expect(html).toContain('Пределы');
    expect(html).toContain('Шпаргалка');
    expect(html).toContain('План');
    expect(html).toContain('Что такое предел?');
    expect(html).toContain('Скопировать себе');
    expect(html).not.toContain('Готов');
    expect(html).not.toContain('В работе');
  });

  it('explains a missing or revoked link', () => {
    const html = renderToStaticMarkup(
      <SharedExamPage exam={null} isLoading={false} error="Ссылка недействительна или доступ закрыт." isCopying={false} copyError={null} onCopy={() => undefined} />,
    );

    expect(html).toContain('Ссылка недействительна или доступ закрыт.');
    expect(html).not.toContain('Скопировать себе');
  });

  it('shows an empty state when a shared exam has no tickets', () => {
    const html = renderToStaticMarkup(
      <SharedExamPage
        exam={{ exam: { title: 'Пустой экзамен', examDate: '2027-01-15', ticketCount: 0 }, tickets: [] }}
        isLoading={false}
        error={null}
        isCopying={false}
        copyError={null}
        onCopy={() => undefined}
      />,
    );

    expect(html).toContain('В этом экзамене пока нет билетов.');
  });
});
