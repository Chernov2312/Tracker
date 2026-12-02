import { RegisterSchema } from '@tracker/shared';

export interface RegisterFormValues {
  email: string;
  password: string;
  confirmPassword: string;
}

export interface RegisterFieldErrors {
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export type RegisterValidationResult =
  | {
      success: true;
      data: {
        email: string;
        password: string;
      };
      errors: RegisterFieldErrors;
    }
  | {
      success: false;
      errors: RegisterFieldErrors;
    };

export function validateRegisterForm(values: RegisterFormValues): RegisterValidationResult {
  const normalizedEmail = values.email.trim().toLowerCase();
  const errors: RegisterFieldErrors = {};

  if (!normalizedEmail) {
    errors.email = 'Введите электронную почту';
  } else {
    const emailResult = RegisterSchema.shape.email.safeParse(normalizedEmail);
    if (!emailResult.success) {
      errors.email = 'Введите корректный адрес электронной почты';
    }
  }

  if (!values.password) {
    errors.password = 'Введите пароль';
  } else {
    const passwordResult = RegisterSchema.shape.password.safeParse(values.password);
    if (!passwordResult.success) {
      errors.password =
        values.password.length < 6
          ? 'Пароль должен содержать не менее 6 символов'
          : 'Пароль слишком длинный';
    }
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Повторите пароль';
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Пароли не совпадают';
  }

  if (errors.email || errors.password || errors.confirmPassword) {
    return { success: false, errors };
  }

  const parsed = RegisterSchema.safeParse({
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
      email: normalizedEmail,
      password: parsed.data.password,
    },
    errors: {},
  };
}
