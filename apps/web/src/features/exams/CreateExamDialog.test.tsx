import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CreateExamDialog } from './CreateExamDialog.js';

describe('CreateExamDialog', () => {
  it('renders nothing when closed', () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <CreateExamDialog open={false} onClose={() => undefined} />
      </QueryClientProvider>,
    );

    expect(html).toBe('');
  });

  it('renders the dialog fields and submit button when open', () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <CreateExamDialog open={true} onClose={() => undefined} />
      </QueryClientProvider>,
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('Новый экзамен');
    expect(html).toContain('id="exam-title"');
    expect(html).toContain('id="exam-date"');
    expect(html).toContain('id="exam-tickets"');
    expect(html).toContain('Распознано: 0');
    expect(html).toContain('Создать экзамен');
  });
});
