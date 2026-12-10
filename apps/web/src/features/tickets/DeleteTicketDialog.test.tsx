import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DeleteTicketDialog } from './DeleteTicketDialog.js';

describe('DeleteTicketDialog', () => {
  it('renders nothing when closed', () => {
    const html = renderToStaticMarkup(
      <DeleteTicketDialog
        open={false}
        ticketNumber="#04"
        ticketTitle="Критерий Коши"
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(html).toBe('');
  });

  it('renders confirmation dialog with ticket number, title, and error', () => {
    const html = renderToStaticMarkup(
      <DeleteTicketDialog
        open={true}
        ticketNumber="#04"
        ticketTitle="Критерий Коши"
        error="Не удалось удалить билет."
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );

    expect(html).toContain('Удалить билет #04?');
    expect(html).toContain('Критерий Коши');
    expect(html).toContain('Не удалось удалить билет.');
  });
});
