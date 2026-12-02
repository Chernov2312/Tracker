import { LoginSchema, type LoginInput } from '@tracker/shared';

export type LoginFormValues = LoginInput;

export interface LoginFieldErrors {
  email?: string;
  password?: string;
}

type LoginValidationResult =
  | { success: true; data: LoginInput; errors: LoginFieldErrors }
  | { success: false; errors: LoginFieldErrors };

export function validateLoginForm(values: LoginFormValues): LoginValidationResult {
  const parsed = LoginSchema.safeParse(values);
  if (parsed.success) return { success: true, data: parsed.data, errors: {} };

  const errors: LoginFieldErrors = {};
  for (const issue of parsed.error.issues) {
    if (issue.path[0] === 'email') {
      errors.email = values.email.trim() ? 'Введите корректный адрес электронной почты' : 'Введите электронную почту';
    }
    if (issue.path[0] === 'password') errors.password = 'Введите пароль';
  }
  return { success: false, errors };
}
