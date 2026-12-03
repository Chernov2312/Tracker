import { describe, expect, it } from 'vitest';
import { validateCreateExamForm } from './examValidation.js';

describe('validateCreateExamForm', () => {
  it('accepts valid title, ISO date, and non-empty tickets list', () => {
    const result = validateCreateExamForm({
      title: '  Матанализ  ',
      examDate: '2026-12-20',
      rawTicketsText: '1. Пределы\n2. Производные',
    });

    expect(result).toEqual({
      success: true,
      data: {
        title: 'Матанализ',
        examDate: '2026-12-20',
        rawTicketsText: '1. Пределы\n2. Производные',
      },
      errors: {},
    });
  });

  it('returns field errors when required fields are empty or invalid', () => {
    const result = validateCreateExamForm({
      title: '   ',
      examDate: '20-12-2026',
      rawTicketsText: '1.   \n   ',
    });

    expect(result.success).toBe(false);
    expect(result.errors).toEqual({
      title: 'Введите название предмета',
      examDate: 'Укажите корректную дату (4-значный год)',
      rawTicketsText: 'Вставьте хотя бы один билет или вопрос',
    });
  });
});
