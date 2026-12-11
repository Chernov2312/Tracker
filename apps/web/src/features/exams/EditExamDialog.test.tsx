// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditExamDialog } from './EditExamDialog.js';

const sampleExam = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  title: 'Математический анализ',
  examDate: '2026-06-20',
  createdAt: '2026-06-01T00:00:00.000Z',
};

afterEach(() => cleanup());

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
        exam={sampleExam}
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

  it('validates fields, submits trimmed input, and closes on Escape', () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    render(
      <EditExamDialog
        open={true}
        exam={sampleExam}
        onClose={onClose}
        onSave={onSave}
      />,
    );

    const titleInput = screen.getByLabelText('Предмет');
    const dateInput = screen.getByLabelText('Дата сдачи');

    fireEvent.change(titleInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(screen.getByRole('alert').textContent).toContain('Введите название предмета');
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(titleInput, { target: { value: '  Алгебра  ' } });
    fireEvent.change(dateInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(screen.getByRole('alert').textContent).toContain('Укажите корректную дату сдачи');
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(dateInput, { target: { value: '2026-07-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(onSave).toHaveBeenCalledWith({ title: 'Алгебра', examDate: '2026-07-01' });

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
