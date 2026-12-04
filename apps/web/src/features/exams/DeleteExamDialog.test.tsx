import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DeleteExamDialog } from './DeleteExamDialog.js';

describe('DeleteExamDialog', () => {
  it('renders nothing when closed', () => {
    const html = renderToStaticMarkup(
      <DeleteExamDialog
        open={false}
        examTitle="Матанализ"
        onClose={() => undefined}
        onConfirm={() => undefined}
      />,
    );

    expect(html).toBe('');
  });

  it('renders confirmation dialog with exam title and error message when provided', () => {
    const html = renderToStaticMarkup(
      <DeleteExamDialog
        open
        examTitle="Матанализ"
        error="Не удалось удалить экзамен."
        onClose={() => undefined}
        onConfirm={() => undefined}
      />,
    );

    expect(html).toContain('Удалить экзамен?');
    expect(html).toContain('Матанализ');
    expect(html).toContain('Отмена');
    expect(html).toContain('Удалить');
    expect(html).toContain('Не удалось удалить экзамен.');
  });
});
