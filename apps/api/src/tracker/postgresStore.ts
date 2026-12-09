import type { CreateExamInput, ExamDto, ParsedTicket, TicketDto, TicketStatus } from '@tracker/shared';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { exams, tickets } from '../db/schema.js';

type NewExam = Pick<CreateExamInput, 'title' | 'examDate'>;

export type TrackerStore = {
  listExams(userId: string): Promise<ExamDto[]>;
  createExam(userId: string, exam: NewExam, parsedTickets: ParsedTicket[]): Promise<ExamDto>;
  findExam(userId: string, examId: string): Promise<{ exam: ExamDto; tickets: TicketDto[] } | null>;
  updateTicketStatus(userId: string, ticketId: string, status: TicketStatus): Promise<TicketDto | null>;
  deleteExam(userId: string, examId: string): Promise<boolean>;
};

function toExamDto(exam: typeof exams.$inferSelect): ExamDto {
  return { ...exam, createdAt: exam.createdAt.toISOString() };
}

const ticketSummaryColumns = {
  id: tickets.id,
  examId: tickets.examId,
  orderIndex: tickets.orderIndex,
  title: tickets.title,
  status: tickets.status,
  updatedAt: tickets.updatedAt,
};

function toTicketDto(ticket: Pick<typeof tickets.$inferSelect, keyof TicketDto>): TicketDto {
  return { ...ticket, updatedAt: ticket.updatedAt.toISOString() };
}

export function createPostgresTrackerStore(db: Db): TrackerStore {
  return {
    async listExams(userId) {
      const rows = await db.select().from(exams).where(eq(exams.userId, userId))
        .orderBy(desc(exams.createdAt), desc(exams.id));
      return rows.map(toExamDto);
    },

    async createExam(userId, exam, parsedTickets) {
      return db.transaction(async (tx) => {
        const [created] = await tx.insert(exams).values({ ...exam, userId }).returning();
        if (!created) throw new Error('Exam insert returned no row');

        await tx.insert(tickets).values(parsedTickets.map((ticket) => ({ ...ticket, examId: created.id })));
        return toExamDto(created);
      });
    },

    async findExam(userId, examId) {
      const rows = await db.select({ exam: exams, ticket: ticketSummaryColumns }).from(exams)
        .leftJoin(tickets, eq(tickets.examId, exams.id))
        .where(and(eq(exams.id, examId), eq(exams.userId, userId)))
        .orderBy(tickets.orderIndex, tickets.id);
      const exam = rows[0]?.exam;
      if (!exam) return null;

      return {
        exam: toExamDto(exam),
        tickets: rows.flatMap(({ ticket }) => ticket ? [toTicketDto(ticket)] : []),
      };
    },

    async updateTicketStatus(userId, ticketId, status) {
      const ownedExams = db.select({ id: exams.id }).from(exams).where(eq(exams.userId, userId));
      const [ticket] = await db.update(tickets).set({ status, updatedAt: sql`now()` })
        .where(and(eq(tickets.id, ticketId), inArray(tickets.examId, ownedExams)))
        .returning(ticketSummaryColumns);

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
