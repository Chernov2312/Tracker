import { RegisterSchema } from '@tracker/shared';
import type { RegisterInput } from '@tracker/shared';

export type RegisterFormValues = RegisterInput & {
  confirmPassword: string;
};

export interface RegisterFieldErrors {
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export type RegisterValidationResult =
  | {
      success: true;
      data: RegisterInput;
      errors: RegisterFieldErrors;
    }
  | {
      success: false;
      errors: RegisterFieldErrors;
    };

export function validateRegisterForm(values: RegisterFormValues): RegisterValidationResult {
  const parsed = RegisterSchema.safeParse(values);
  const errors: RegisterFieldErrors = {};

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === 'email') {
        errors.email = values.email.trim()
          ? 'Введите корректный адрес электронной почты'
          : 'Введите электронную почту';
      }
      if (issue.path[0] === 'password') {
        if (!values.password) errors.password = 'Введите пароль';
        else if (issue.code === 'too_small') errors.password = `Пароль должен содержать не менее ${issue.minimum} символов`;
        else errors.password = 'Пароль слишком длинный';
      }
    }
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Повторите пароль';
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Пароли не совпадают';
  }

  if (!parsed.success || errors.confirmPassword) {
    return { success: false, errors };
  }

  return { success: true, data: parsed.data, errors };
}
