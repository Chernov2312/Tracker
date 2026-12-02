import { describe, expect, it } from 'vitest';
import { validateLoginForm } from './loginValidation.js';

describe('validateLoginForm', () => {
  it('accepts valid credentials and normalizes email', () => {
    const result = validateLoginForm({
      email: '  Student@NSU.ru ',
      password: 'secret',
    });

    expect(result).toEqual({
      success: true,
      data: {
        email: 'student@nsu.ru',
        password: 'secret',
      },
      errors: {},
    });
  });

  it('returns field errors for empty inputs', () => {
    const result = validateLoginForm({
      email: '  ',
      password: '',
    });

    expect(result.success).toBe(false);
    expect(result.errors).toEqual({
      email: 'Введите электронную почту',
      password: 'Введите пароль',
    });
  });

  it('rejects invalid email format', () => {
    const result = validateLoginForm({
      email: 'invalid-email',
      password: 'secret',
    });

    expect(result.success).toBe(false);
    expect(result.errors.email).toBe('Введите корректный адрес электронной почты');
  });
});
