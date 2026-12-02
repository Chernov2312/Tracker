import { LoginSchema } from '@tracker/shared';

export interface LoginFormValues {
  email: string;
  password: string;
}

export interface LoginFieldErrors {
  email?: string;
  password?: string;
}

export type LoginValidationResult =
  | {
      success: true;
      data: {
        email: string;
        password: string;
      };
      errors: LoginFieldErrors;
    }
  | {
      success: false;
      errors: LoginFieldErrors;
    };

export function validateLoginForm(values: LoginFormValues): LoginValidationResult {
  const normalizedEmail = values.email.trim().toLowerCase();
  const errors: LoginFieldErrors = {};

  if (!normalizedEmail) {
    errors.email = 'Введите электронную почту';
  } else {
    const emailResult = LoginSchema.shape.email.safeParse(normalizedEmail);
    if (!emailResult.success) {
      errors.email = 'Введите корректный адрес электронной почты';
    }
  }

  if (!values.password) {
    errors.password = 'Введите пароль';
  } else {
    const passwordResult = LoginSchema.shape.password.safeParse(values.password);
    if (!passwordResult.success) {
      errors.password = 'Введите пароль';
    }
  }

  if (errors.email || errors.password) {
    return { success: false, errors };
  }

  const parsed = LoginSchema.safeParse({
    email: normalizedEmail,
    password: values.password,
  });

  if (!parsed.success) {
    return {
      success: false,
      errors: {
        email: 'Проверьте корректность электронной почты и пароля',
      },
    };
  }

  return {
    success: true,
    data: {
      email: parsed.data.email,
      password: parsed.data.password,
    },
    errors: {},
  };
}
