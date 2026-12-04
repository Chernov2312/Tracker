import { randomUUID } from 'node:crypto';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPostgresTrackerStore } from '../tracker/postgresStore.js';
import { createDb, migrateDb } from './index.js';
import { exams, tickets, users } from './schema.js';

describe('migrated PostgreSQL schema', () => {
  let container: StartedPostgreSqlContainer | undefined;
  let db: ReturnType<typeof createDb>;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17-alpine').start();
    db = createDb(container.getConnectionUri());
    await migrateDb(db);
  }, 180_000);

  afterAll(async () => {
    try {
      await db?.$client.end({ timeout: 5 });
    } finally {
      await container?.stop({ timeout: 10_000 });
    }
  }, 30_000);

  const insertUser = (email = `${randomUUID()}@example.com`) =>
    db.insert(users).values({ email, passwordHash: 'fixture-hash' });

  const insertExam = (userId: string) =>
    db.insert(exams).values({ userId, title: 'Calculus', examDate: '2027-01-15' });

  const insertTicket = (examId: string) =>
    db.insert(tickets).values({ examId, orderIndex: 1, title: 'Integrals' });

  async function createExamWithTicket() {
    const [user] = await insertUser().returning({ id: users.id });
    const [exam] = await insertExam(user!.id).returning({ id: exams.id });
    const [ticket] = await insertTicket(exam!.id).returning();
    return { userId: user!.id, examId: exam!.id, ticket: ticket! };
  }

  it('rejects duplicate user emails with a unique constraint violation', async () => {
    const email = 'duplicate@example.com';
    await insertUser(email);

    await expect(insertUser(email)).rejects.toMatchObject({ cause: { code: '23505' } });
  });

  it('rejects an exam whose owner does not exist', async () => {
    await expect(insertExam(randomUUID())).rejects.toMatchObject({ cause: { code: '23503' } });
  });

  it('rejects a ticket whose exam does not exist', async () => {
    await expect(insertTicket(randomUUID())).rejects.toMatchObject({ cause: { code: '23503' } });
  });

  it('defaults new tickets to not_started and stores other valid statuses', async () => {
    const { examId, ticket } = await createExamWithTicket();
    expect(ticket).toMatchObject({ examId, status: 'not_started' });

    for (const status of ['in_progress', 'repeat', 'done'] as const) {
      const rows = await db.update(tickets).set({ status }).where(eq(tickets.id, ticket.id))
        .returning({ status: tickets.status });
      expect(rows).toEqual([{ status }]);
    }
  });

  it('rolls back the exam if PostgreSQL rejects a ticket', async () => {
    const [user] = await insertUser().returning({ id: users.id });
    const tracker = createPostgresTrackerStore(db);

    await expect(tracker.createExam(user!.id, { title: 'Calculus', examDate: '2027-01-15' }, [
      { orderIndex: 1, title: 'Integrals' },
      { orderIndex: 2_147_483_648, title: 'Derivatives' },
    ])).rejects.toMatchObject({ cause: { code: '22003' } });

    expect(await tracker.listExams(user!.id)).toEqual([]);
  });

  it('rejects ticket statuses outside the PostgreSQL enum', async () => {
    const { ticket } = await createExamWithTicket();
    const update = db.execute(sql`UPDATE ${tickets} SET status = ${'invalid'} WHERE id = ${ticket.id}`);

    await expect(update).rejects.toMatchObject({ cause: { code: '22P02' } });
  });

  it('deletes an owner’s exams and tickets while preserving another owner’s data', async () => {
    const removed = await createExamWithTicket();
    const retained = await createExamWithTicket();

    await db.delete(users).where(eq(users.id, removed.userId));

    expect(await db.select().from(exams).where(eq(exams.id, removed.examId))).toEqual([]);
    expect(await db.select().from(tickets).where(eq(tickets.id, removed.ticket.id))).toEqual([]);
    expect(await db.select().from(exams).where(eq(exams.id, retained.examId)))
      .toEqual([expect.objectContaining({ userId: retained.userId })]);
    expect(await db.select().from(tickets).where(eq(tickets.id, retained.ticket.id)))
      .toEqual([retained.ticket]);
  });
});
