import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPostgresTrackerStore } from '../tracker/postgresStore.js';
import { createDb, migrateDb } from './index.js';
import { aiUsage, exams, tickets, users } from './schema.js';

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
    expect(ticket).toMatchObject({ examId, status: 'not_started', notes: '', selfCheckItems: [] });

    for (const status of ['in_progress', 'repeat', 'done'] as const) {
      const rows = await db.update(tickets).set({ status }).where(eq(tickets.id, ticket.id))
        .returning({ status: tickets.status });
      expect(rows).toEqual([{ status }]);
    }
  });

  it('backfills ticket content defaults when upgrading an existing Sprint 1 database', async () => {
    await db.execute(sql`CREATE DATABASE sprint_one`);
    const url = new URL(container!.getConnectionUri());
    url.pathname = '/sprint_one';
    const previousDb = createDb(url.href);
    const migrationsFolder = await mkdtemp(join(tmpdir(), 'tracker-sprint-one-'));
    try {
      const source = fileURLToPath(new URL('../../drizzle', import.meta.url));
      const journal = JSON.parse(await readFile(join(source, 'meta', '_journal.json'), 'utf8')) as {
        entries: { idx: number; tag: string }[];
      };
      journal.entries = journal.entries.filter(({ idx }) => idx <= 2);
      await mkdir(join(migrationsFolder, 'meta'));
      await writeFile(join(migrationsFolder, 'meta', '_journal.json'), JSON.stringify(journal));
      for (const { tag } of journal.entries) {
        await copyFile(join(source, `${tag}.sql`), join(migrationsFolder, `${tag}.sql`));
      }

      await migrate(previousDb, { migrationsFolder });
      const [user] = await previousDb.insert(users).values({
        email: 'legacy@example.com', passwordHash: 'fixture-hash',
      }).returning({ id: users.id });
      const [exam] = await previousDb.execute<{ id: string }>(sql`
        INSERT INTO exams (user_id, title, exam_date)
        VALUES (${user!.id}, 'Calculus', '2027-01-15') RETURNING id
      `);
      const [ticket] = await previousDb.execute<{ id: string }>(sql`
        INSERT INTO tickets (exam_id, order_index, title, status)
        VALUES (${exam!.id}, 1, 'Integrals', 'done') RETURNING id
      `);

      await migrateDb(previousDb);

      const [upgraded] = await previousDb.select().from(tickets).where(eq(tickets.id, ticket!.id));
      expect(upgraded).toMatchObject({ title: 'Integrals', status: 'done', notes: '', selfCheckItems: [] });
      const [upgradedExam] = await previousDb.select().from(exams).where(eq(exams.id, exam!.id));
      expect(upgradedExam).toMatchObject({ title: 'Calculus', shareToken: null });
    } finally {
      await previousDb.$client.end({ timeout: 5 });
      await rm(migrationsFolder, { recursive: true, force: true });
    }
  });

  it('keeps content out of the existing ticket summary and status response', async () => {
    const { userId, examId, ticket } = await createExamWithTicket();
    await db.update(tickets).set({ notes: '# Integrals' }).where(eq(tickets.id, ticket.id));
    const tracker = createPostgresTrackerStore(db);

    const details = await tracker.findExam(userId, examId);
    const updated = await tracker.updateTicketStatus(userId, ticket.id, 'done');

    expect(details?.tickets).toEqual([{
      id: ticket.id, examId, orderIndex: 1, title: 'Integrals',
      status: 'not_started', updatedAt: ticket.updatedAt.toISOString(),
    }]);
    expect(updated).toEqual({
      id: ticket.id, examId, orderIndex: 1, title: 'Integrals', status: 'done', updatedAt: expect.any(String),
    });
  });

  it('records both AI kinds, rejects invalid rows, and deletes usage with its owner', async () => {
    const [user] = await insertUser().returning({ id: users.id });
    const entries = await db.insert(aiUsage).values([
      { userId: user!.id, kind: 'notes' }, { userId: user!.id, kind: 'questions' },
    ]).returning();
    expect(entries).toMatchObject([
      { userId: user!.id, kind: 'notes', createdAt: expect.any(Date) },
      { userId: user!.id, kind: 'questions', createdAt: expect.any(Date) },
    ]);
    await expect(db.insert(aiUsage).values({ userId: randomUUID(), kind: 'notes' }))
      .rejects.toMatchObject({ cause: { code: '23503' } });
    await expect(db.execute(sql`UPDATE ${aiUsage} SET kind = ${'invalid'} WHERE user_id = ${user!.id}`))
      .rejects.toMatchObject({ cause: { code: '22P02' } });

    await db.delete(users).where(eq(users.id, user!.id));

    expect(await db.select().from(aiUsage).where(eq(aiUsage.userId, user!.id))).toEqual([]);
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
