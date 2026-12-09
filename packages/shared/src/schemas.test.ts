import { describe, expect, it } from 'vitest';
import {
  AiErrorSchema, AiNotesRequestSchema, AiStatusResponseSchema, AiTicketResponseSchema,
  AppendTicketsResponseSchema, AppendTicketsSchema, CreateExamSchema, LoginSchema, RegisterSchema,
  SelfCheckItemSchema, TicketDetailsSchema, UpdateExamResponseSchema, UpdateExamSchema, UpdateTicketResponseSchema,
  UpdateTicketSchema, UpdateTicketStatusSchema,
} from './index.js';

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

describe('ticket content contracts', () => {
  const selfCheckItem = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    question: 'Что такое предел?',
    answer: '',
  };
  const exam = {
    id: '550e8400-e29b-41d4-a716-446655440001',
    userId: '550e8400-e29b-41d4-a716-446655440002',
    title: 'Матанализ',
    examDate: '2026-12-15',
    createdAt: '2026-12-09T00:00:00.000Z',
  };
  const ticket = {
    id: '550e8400-e29b-41d4-a716-446655440003',
    examId: exam.id,
    orderIndex: 1,
    title: 'Пределы',
    status: 'not_started',
    updatedAt: exam.createdAt,
    notes: '',
    selfCheckItems: [],
  };

  it('validates self-check item IDs and inclusive text limits', () => {
    expect(SelfCheckItemSchema.parse(selfCheckItem)).toEqual(selfCheckItem);
    expect(SelfCheckItemSchema.safeParse({ ...selfCheckItem, question: 'x'.repeat(500), answer: 'x'.repeat(2000) }).success)
      .toBe(true);
    for (const invalid of [{ id: 'no-id' }, { question: '' }, { question: 'x'.repeat(501) }, { answer: 'x'.repeat(2001) }]) {
      expect(SelfCheckItemSchema.safeParse({ ...selfCheckItem, ...invalid }).success).toBe(false);
    }
  });

  it('requires at least one valid edit and preserves status-only updates', () => {
    expect(UpdateExamSchema.parse({ title: ' Математика ' })).toEqual({ title: 'Математика' });
    expect(UpdateExamSchema.parse({ examDate: exam.examDate })).toEqual({ examDate: exam.examDate });
    expect(UpdateExamSchema.safeParse({}).success).toBe(false);
    expect(UpdateExamSchema.safeParse({ title: ' ' }).success).toBe(false);
    expect(UpdateExamSchema.safeParse({ examDate: '2026-02-30' }).success).toBe(false);

    expect(UpdateTicketSchema.parse({ status: 'done' })).toEqual({ status: 'done' });
    expect(UpdateTicketSchema.parse({ notes: '' })).toEqual({ notes: '' });
    expect(UpdateTicketSchema.parse({ selfCheckItems: [] })).toEqual({ selfCheckItems: [] });
    expect(UpdateTicketSchema.safeParse({}).success).toBe(false);
    expect(UpdateTicketSchema.safeParse({ ignored: true }).success).toBe(false);
    expect(UpdateTicketSchema.safeParse({ title: ' ' }).success).toBe(false);
    expect(UpdateTicketSchema.safeParse({ status: 'unknown' }).success).toBe(false);
  });

  it('enforces ticket content limits without trimming Markdown', () => {
    const notes = '  # План\n\n';
    const items = Array.from({ length: 30 }, () => selfCheckItem);

    expect(UpdateTicketSchema.parse({ notes })).toEqual({ notes });
    expect(UpdateTicketSchema.safeParse({ notes: 'x'.repeat(20_000), selfCheckItems: items }).success).toBe(true);
    expect(UpdateTicketSchema.safeParse({ notes: 'x'.repeat(20_001) }).success).toBe(false);
    expect(UpdateTicketSchema.safeParse({ selfCheckItems: [...items, selfCheckItem] }).success).toBe(false);
    expect(UpdateTicketSchema.safeParse({ notes: 'a\u0000b' }).success).toBe(false);
  });

  it('describes append, detail and update payloads', () => {
    expect(AppendTicketsSchema.parse({ rawTicketsText: '1. Пределы' })).toEqual({ rawTicketsText: '1. Пределы' });
    expect(AppendTicketsSchema.safeParse({}).success).toBe(false);
    expect(TicketDetailsSchema.parse(ticket)).toEqual(ticket);
    expect(TicketDetailsSchema.safeParse({ ...ticket, selfCheckItems: undefined }).success).toBe(false);
    expect(AppendTicketsResponseSchema.parse({ tickets: [ticket] })).toEqual({ tickets: [ticket] });
    expect(UpdateTicketResponseSchema.parse({ ticket })).toEqual({ ticket });
    const updatedExam = { ...exam, shareToken: null, isShared: false };
    expect(UpdateExamResponseSchema.parse(updatedExam)).toEqual(updatedExam);
  });

  it('validates AI responses and defaults notes mode to replace', () => {
    expect(AiNotesRequestSchema.parse(undefined)).toEqual({ mode: 'replace' });
    expect(AiNotesRequestSchema.parse({})).toEqual({ mode: 'replace' });
    expect(AiNotesRequestSchema.parse({ mode: 'append' })).toEqual({ mode: 'append' });
    expect(AiNotesRequestSchema.safeParse({ mode: 'invalid' }).success).toBe(false);
    const status = { enabled: true, provider: 'mock', remainingToday: 0, dailyLimit: 20 };
    expect(AiStatusResponseSchema.parse(status)).toEqual(status);
    expect(AiStatusResponseSchema.safeParse({ ...status, provider: 'other' }).success).toBe(false);
    expect(AiStatusResponseSchema.safeParse({ ...status, remainingToday: -1 }).success).toBe(false);
    expect(AiTicketResponseSchema.parse({ ticket, remainingToday: 0 })).toEqual({ ticket, remainingToday: 0 });
    for (const code of ['AI_DISABLED', 'AI_RATE_LIMITED', 'AI_UPSTREAM_ERROR']) {
      expect(AiErrorSchema.parse({ code })).toEqual({ code });
    }
  });
});
