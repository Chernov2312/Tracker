import type { ExamDto, TicketDto, TicketStatus } from '@tracker/shared';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { exams, tickets } from '../db/schema.js';

export type TrackerStore = {
  findExam(userId: string, examId: string): Promise<{ exam: ExamDto; tickets: TicketDto[] } | null>;
  updateTicketStatus(userId: string, ticketId: string, status: TicketStatus): Promise<TicketDto | null>;
  deleteExam(userId: string, examId: string): Promise<boolean>;
};

function toTicketDto(ticket: typeof tickets.$inferSelect): TicketDto {
  return { ...ticket, updatedAt: ticket.updatedAt.toISOString() };
}

export function createPostgresTrackerStore(db: Db): TrackerStore {
  return {
    async findExam(userId, examId) {
      const rows = await db.select({ exam: exams, ticket: tickets }).from(exams)
        .leftJoin(tickets, eq(tickets.examId, exams.id))
        .where(and(eq(exams.id, examId), eq(exams.userId, userId)))
        .orderBy(tickets.orderIndex, tickets.id);
      const exam = rows[0]?.exam;
      if (!exam) return null;

      return {
        exam: { ...exam, createdAt: exam.createdAt.toISOString() },
        tickets: rows.flatMap(({ ticket }) => ticket ? [toTicketDto(ticket)] : []),
      };
    },

    async updateTicketStatus(userId, ticketId, status) {
      const ownedExams = db.select({ id: exams.id }).from(exams).where(eq(exams.userId, userId));
      const [ticket] = await db.update(tickets).set({ status, updatedAt: sql`now()` })
        .where(and(eq(tickets.id, ticketId), inArray(tickets.examId, ownedExams)))
        .returning();

      return ticket ? toTicketDto(ticket) : null;
    },

    async deleteExam(userId, examId) {
      const [exam] = await db.delete(exams)
        .where(and(eq(exams.id, examId), eq(exams.userId, userId)))
        .returning({ id: exams.id });
      return exam !== undefined;
    },
  };
}
