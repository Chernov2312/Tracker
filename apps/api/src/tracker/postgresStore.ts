import type {
  CreateExamInput, ExamDto, ParsedTicket, TicketDetails, TicketDto, TicketStatus,
  UpdateExamInput, UpdateExamResponse, UpdateTicketInput,
} from '@tracker/shared';
import { and, desc, eq, inArray, max, sql } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { exams, tickets } from '../db/schema.js';

type NewExam = Pick<CreateExamInput, 'title' | 'examDate'>;

export type TrackerStore = {
  listExams(userId: string): Promise<ExamDto[]>;
  createExam(userId: string, exam: NewExam, parsedTickets: ParsedTicket[]): Promise<ExamDto>;
  findExam(userId: string, examId: string): Promise<{ exam: ExamDto; tickets: TicketDto[] } | null>;
  updateExam(userId: string, examId: string, changes: UpdateExamInput): Promise<UpdateExamResponse | null>;
  appendTickets(userId: string, examId: string, parsedTickets: ParsedTicket[]): Promise<TicketDetails[] | null>;
  findTicket(userId: string, ticketId: string): Promise<TicketDetails | null>;
  updateTicket(userId: string, ticketId: string, changes: UpdateTicketInput): Promise<TicketDetails | null>;
  updateTicketStatus(userId: string, ticketId: string, status: TicketStatus): Promise<TicketDto | null>;
  deleteTicket(userId: string, ticketId: string): Promise<boolean>;
  deleteExam(userId: string, examId: string): Promise<boolean>;
};

function toExamDto({ id, userId, title, examDate, createdAt }: typeof exams.$inferSelect): ExamDto {
  return { id, userId, title, examDate, createdAt: createdAt.toISOString() };
}

const ticketSummaryColumns = {
  id: tickets.id,
  examId: tickets.examId,
  orderIndex: tickets.orderIndex,
  title: tickets.title,
  status: tickets.status,
  updatedAt: tickets.updatedAt,
};

export function toTicketDto<T extends { updatedAt: Date }>({ updatedAt, ...ticket }: T) {
  return { ...ticket, updatedAt: updatedAt.toISOString() };
}

export function createPostgresTrackerStore(db: Db): TrackerStore {
  const ownedTicket = (userId: string, ticketId: string) => {
    const ownedExams = db.select({ id: exams.id }).from(exams).where(eq(exams.userId, userId));
    return and(eq(tickets.id, ticketId), inArray(tickets.examId, ownedExams));
  };
  const updateOwnedTicket = (userId: string, ticketId: string, changes: UpdateTicketInput) =>
    db.update(tickets).set({ ...changes, updatedAt: sql`now()` }).where(ownedTicket(userId, ticketId));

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

    async updateExam(userId, examId, changes) {
      const [exam] = await db.update(exams).set(changes)
        .where(and(eq(exams.id, examId), eq(exams.userId, userId))).returning();
      if (!exam) return null;

      return { ...toExamDto(exam), shareToken: exam.shareToken, isShared: exam.shareToken !== null };
    },

    async appendTickets(userId, examId, parsedTickets) {
      return db.transaction(async (tx) => {
        // Both operations that change ticket order lock the parent exam first.
        const [exam] = await tx.select({ id: exams.id }).from(exams)
          .where(and(eq(exams.id, examId), eq(exams.userId, userId))).for('no key update');
        if (!exam) return null;

        const [row] = await tx.select({ maxOrder: max(tickets.orderIndex) }).from(tickets).where(eq(tickets.examId, examId));
        const offset = row?.maxOrder ?? 0;
        const appended = await tx.insert(tickets).values(parsedTickets.map((ticket) => ({
          ...ticket, examId, orderIndex: offset + ticket.orderIndex,
        }))).returning();

        return appended.sort((left, right) => left.orderIndex - right.orderIndex).map(toTicketDto);
      });
    },

    async findTicket(userId, ticketId) {
      const [ticket] = await db.select().from(tickets).where(ownedTicket(userId, ticketId));
      return ticket ? toTicketDto(ticket) : null;
    },

    async updateTicket(userId, ticketId, changes) {
      const [ticket] = await updateOwnedTicket(userId, ticketId, changes).returning();
      return ticket ? toTicketDto(ticket) : null;
    },

    async updateTicketStatus(userId, ticketId, status) {
      const [ticket] = await updateOwnedTicket(userId, ticketId, { status }).returning(ticketSummaryColumns);
      return ticket ? toTicketDto(ticket) : null;
    },

    async deleteTicket(userId, ticketId) {
      return db.transaction(async (tx) => {
        const [exam] = await tx.select({ id: exams.id }).from(exams)
          .innerJoin(tickets, eq(tickets.examId, exams.id))
          .where(and(eq(tickets.id, ticketId), eq(exams.userId, userId)))
          .for('no key update', { of: exams });
        if (!exam) return false;

        const [deleted] = await tx.delete(tickets).where(and(eq(tickets.id, ticketId), eq(tickets.examId, exam.id)))
          .returning({ id: tickets.id });
        if (!deleted) return false;

        await tx.execute(sql`
          WITH ordered AS (
            SELECT ${tickets.id},
              row_number() OVER (ORDER BY ${tickets.orderIndex}, ${tickets.id})::integer AS new_order_index
            FROM ${tickets}
            WHERE ${tickets.examId} = ${exam.id}
          )
          UPDATE ${tickets}
          SET order_index = ordered.new_order_index
          FROM ordered
          WHERE ${tickets.id} = ordered.id AND ${tickets.orderIndex} <> ordered.new_order_index
        `);

        return true;
      });
    },

    async deleteExam(userId, examId) {
      const [exam] = await db.delete(exams)
        .where(and(eq(exams.id, examId), eq(exams.userId, userId)))
        .returning({ id: exams.id });
      return exam !== undefined;
    },
  };
}
