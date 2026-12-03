import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { exams, tickets } from '../db/schema.js';
import type { ResourceOwners } from './access.js';

export function createPostgresResourceOwners(db: Db): ResourceOwners {
  return {
    async exam(id) {
      const [exam] = await db.select({ userId: exams.userId }).from(exams).where(eq(exams.id, id));
      return exam?.userId ?? null;
    },
    async ticket(id) {
      const [exam] = await db.select({ userId: exams.userId }).from(tickets)
        .innerJoin(exams, eq(exams.id, tickets.examId))
        .where(eq(tickets.id, id));
      return exam?.userId ?? null;
    },
  };
}
