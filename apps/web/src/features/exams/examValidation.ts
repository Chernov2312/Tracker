import { CreateExamSchema } from '@tracker/shared';
import { parseTicketsText } from './parseTickets.js';

export interface CreateExamFormValues {
  title: string;
  examDate: string;
  rawTicketsText: string;
}

export interface CreateExamFieldErrors {
  title?: string;
  examDate?: string;
  rawTicketsText?: string;
}

export type CreateExamValidationResult =
  | {
      success: true;
      data: {
        title: string;
        examDate: string;
        rawTicketsText: string;
      };
      errors: CreateExamFieldErrors;
    }
  | {
      success: false;
      errors: CreateExamFieldErrors;
    };

export function validateCreateExamForm(values: CreateExamFormValues): CreateExamValidationResult {
  const trimmedTitle = values.title.trim();
  const errors: CreateExamFieldErrors = {};

  if (!trimmedTitle) {
    errors.title = 'Введите название предмета';
  } else if (!CreateExamSchema.shape.title.safeParse(trimmedTitle).success) {
    errors.title = 'Введите корректное название предмета';
  }

  if (!values.examDate) {
    errors.examDate = 'Выберите дату экзамена';
  } else if (!CreateExamSchema.shape.examDate.safeParse(values.examDate).success) {
    errors.examDate = 'Укажите корректную дату (4-значный год)';
  }

  const parsedTickets = parseTicketsText(values.rawTicketsText);
  if (parsedTickets.length === 0) {
    errors.rawTicketsText = 'Вставьте хотя бы один билет или вопрос';
  }

  if (errors.title || errors.examDate || errors.rawTicketsText) {
    return { success: false, errors };
  }

  const parsed = CreateExamSchema.safeParse({
    title: trimmedTitle,
    examDate: values.examDate,
    rawTicketsText: values.rawTicketsText,
  });

  if (!parsed.success) {
    return {
      success: false,
      errors: {
        title: 'Проверьте корректность данных экзамена',
      },
    };
  }

  return {
    success: true,
    data: parsed.data,
    errors: {},
  };
}
