import { describe, expect, it } from 'vitest';
import { CreateExamSchema, LoginSchema, RegisterSchema, UpdateTicketStatusSchema } from './index.js';

describe('shared schemas', () => {
  it('validates registration and login credentials', () => {
    expect(RegisterSchema.safeParse({ email: 'student@example.com', password: 'secret' }).success).toBe(true);
    expect(RegisterSchema.safeParse({ email: 'student@example.com', password: '123' }).success).toBe(false);
    expect(LoginSchema.safeParse({ email: 'bad-email', password: 'secret' }).success).toBe(false);
    expect(LoginSchema.safeParse({ email: 'student@example.com', password: '' }).success).toBe(false);
  });

  it('normalizes registration email and limits the password length', () => {
    expect(RegisterSchema.parse({ email: ' Student@EXAMPLE.com ', password: 'secret' }).email)
      .toBe('student@example.com');
    expect(RegisterSchema.safeParse({ email: 'student@example.com', password: 'x'.repeat(129) }).success)
      .toBe(false);
  });

  it('requires a nonblank title and a valid ISO calendar date', () => {
    const exam = { title: ' Математика ', examDate: '2026-12-15', rawTicketsText: '1. Пределы' };

    expect(CreateExamSchema.parse(exam).title).toBe('Математика');
    expect(CreateExamSchema.safeParse({ ...exam, title: ' ' }).success).toBe(false);
    expect(CreateExamSchema.safeParse({ ...exam, examDate: '15.12.2026' }).success).toBe(false);
    expect(CreateExamSchema.safeParse({ ...exam, examDate: '2026-02-30' }).success).toBe(false);
  });

  it('accepts only the specified ticket statuses', () => {
    expect(UpdateTicketStatusSchema.safeParse({ status: 'done' }).success).toBe(true);
    expect(UpdateTicketStatusSchema.safeParse({ status: 'unknown' }).success).toBe(false);
  });
});
