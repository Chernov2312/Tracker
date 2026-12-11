import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EditExamDialog } from './EditExamDialog.js';

describe('EditExamDialog', () => {
  it('renders nothing when closed', () => {
    const html = renderToStaticMarkup(
      <EditExamDialog
        open={false}
        exam={null}
        onClose={() => {}}
        onSave={() => {}}
      />,
    );
    expect(html).toBe('');
  });

  it('renders dialog with current exam title, date, and error alert when open', () => {
    const html = renderToStaticMarkup(
      <EditExamDialog
        open={true}
        exam={{
          id: '11111111-1111-4111-8111-111111111111',
          userId: '22222222-2222-4222-8222-222222222222',
          title: 'Математический анализ',
          examDate: '2026-06-20',
          createdAt: '2026-06-01T00:00:00.000Z',
        }}
        error="Не удалось обновить экзамен."
        onClose={() => {}}
        onSave={() => {}}
      />,
    );

    expect(html).toContain('Редактировать экзамен');
    expect(html).toContain('Математический анализ');
    expect(html).toContain('2026-06-20');
    expect(html).toContain('Не удалось обновить экзамен.');
  });
});
