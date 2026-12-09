import { date, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { AI_USAGE_KINDS, TICKET_STATUSES, type SelfCheckItem } from '@tracker/shared';

export const ticketStatus = pgEnum('ticket_status', TICKET_STATUSES);
export const aiUsageKind = pgEnum('ai_usage_kind', AI_USAGE_KINDS);

export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const refreshSessions = pgTable('refresh_sessions', {
  id: uuid().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (table) => [index().on(table.userId)]);

export const exams = pgTable('exams', {
  id: uuid().primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  examDate: date('exam_date').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  shareToken: text('share_token').unique(),
}, (table) => [index().on(table.userId, table.createdAt, table.id)]);

export const tickets = pgTable('tickets', {
  id: uuid().primaryKey().defaultRandom(),
  examId: uuid('exam_id').notNull().references(() => exams.id, { onDelete: 'cascade' }),
  orderIndex: integer('order_index').notNull(),
  title: text().notNull(),
  status: ticketStatus().notNull().default('not_started'),
  notes: text().notNull().default(''),
  selfCheckItems: jsonb('self_check_items').$type<SelfCheckItem[]>().notNull().default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index().on(table.examId, table.orderIndex)]);

export const aiUsage = pgTable('ai_usage', {
  id: uuid().primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: aiUsageKind().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index().on(table.userId, table.createdAt)]);
