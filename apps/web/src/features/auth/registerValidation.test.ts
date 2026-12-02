import { describe, expect, it } from 'vitest';
import { validateRegisterForm } from './registerValidation.js';

describe('validateRegisterForm', () => {
  it('accepts valid email and matching password and normalizes email', () => {
    const result = validateRegisterForm({
      email: '  Student@NSU.ru ',
      password: 'secret123',
      confirmPassword: 'secret123',
    });

    expect(result).toEqual({
      success: true,
      data: {
        email: 'student@nsu.ru',
        password: 'secret123',
      },
      errors: {},
    });
  });

  it('returns field errors for empty inputs', () => {
    const result = validateRegisterForm({
      email: '   ',
      password: '',
      confirmPassword: '',
    });

    expect(result.success).toBe(false);
    expect(result.errors).toEqual({
      email: 'Введите электронную почту',
      password: 'Введите пароль',
      confirmPassword: 'Повторите пароль',
    });
  });

  it('rejects invalid email format', () => {
    const result = validateRegisterForm({
      email: 'not-an-email',
      password: 'secret123',
      confirmPassword: 'secret123',
    });

    expect(result.success).toBe(false);
    expect(result.errors.email).toBe('Введите корректный адрес электронной почты');
  });

  it('rejects password shorter than 6 characters', () => {
    const result = validateRegisterForm({
      email: 'student@nsu.ru',
      password: '12345',
      confirmPassword: '12345',
    });

    expect(result.success).toBe(false);
    expect(result.errors.password).toBe('Пароль должен содержать не менее 6 символов');
  });

  it('rejects mismatched password confirmation', () => {
    const result = validateRegisterForm({
      email: 'student@nsu.ru',
      password: 'secret123',
      confirmPassword: 'secret456',
    });

    expect(result.success).toBe(false);
    expect(result.errors.confirmPassword).toBe('Пароли не совпадают');
  });
});
