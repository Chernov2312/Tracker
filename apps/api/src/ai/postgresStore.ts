import { UpdateTicketSchema } from '@tracker/shared';
import type { SelfCheckItem, TicketDetails } from '@tracker/shared';
import { and, count, eq, gte, lt, sql } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { aiUsage, exams, tickets, users } from '../db/schema.js';
import { toTicketDto } from '../tracker/postgresStore.js';

export type AiContent =
  | { kind: 'notes'; mode: 'append' | 'replace'; notes: string }
  | { kind: 'questions'; items: SelfCheckItem[] };

type SaveResult = { ticket: TicketDetails } | { code: 'INVALID_INPUT' | 'NOT_FOUND' };

async function usedToday(db: Pick<Db, 'select'>, userId: string, now: Date): Promise<number> {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  const [row] = await db.select({ used: count() }).from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), gte(aiUsage.createdAt, start), lt(aiUsage.createdAt, end)));
  return row?.used ?? 0;
}

export function createPostgresAiStore(db: Db) {
  const ownedTicket = (userId: string, ticketId: string) => and(eq(exams.userId, userId), eq(tickets.id, ticketId));

  return {
    usedToday: (userId: string) => usedToday(db, userId, new Date()),

    async reserve(userId: string, kind: AiContent['kind'], dailyLimit: number): Promise<'AI_RATE_LIMITED' | 'NOT_FOUND' | null> {
      return db.transaction(async (tx) => {
        // A short lock on the user serializes quota reservations across API replicas.
        const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('no key update');
        if (!user) return 'NOT_FOUND';

        const now = new Date();
        if (await usedToday(tx, userId, now) >= dailyLimit) return 'AI_RATE_LIMITED';

        await tx.insert(aiUsage).values({ userId, kind, createdAt: now });
        return null;
      });
    },

    async findTicketContext(userId: string, ticketId: string) {
      const [row] = await db.select({
        examTitle: exams.title,
        ticketTitle: tickets.title,
        notes: tickets.notes,
        questionCount: sql<number>`jsonb_array_length(${tickets.selfCheckItems})`,
      }).from(tickets).innerJoin(exams, eq(tickets.examId, exams.id)).where(ownedTicket(userId, ticketId));
      return row ?? null;
    },

    async save(userId: string, ticketId: string, content: AiContent): Promise<SaveResult> {
      return db.transaction(async (tx) => {
        const [row] = await tx.select({ ticket: tickets }).from(tickets).innerJoin(exams, eq(tickets.examId, exams.id))
          .where(ownedTicket(userId, ticketId)).for('no key update', { of: tickets });
        if (!row) return { code: 'NOT_FOUND' };

        const { notes, selfCheckItems } = row.ticket;
        const changes = content.kind === 'notes'
          ? { notes: content.mode === 'append' && notes ? `${notes}\n\n${content.notes}` : content.notes }
          : { selfCheckItems: [...selfCheckItems, ...content.items] };
        const input = UpdateTicketSchema.safeParse(changes);
        if (!input.success) return { code: 'INVALID_INPUT' };

        const [saved] = await tx.update(tickets).set({ ...input.data, updatedAt: sql`now()` })
          .where(eq(tickets.id, ticketId)).returning();
        return saved ? { ticket: toTicketDto(saved) } : { code: 'NOT_FOUND' };
      });
    },
  };
}

export type AiStore = ReturnType<typeof createPostgresAiStore>;
