import { and, eq, gt } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { refreshSessions, users } from '../db/schema.js';
import type { AuthStore } from './service.js';

export function createPostgresAuthStore(db: Db): AuthStore {
  const userColumns = { id: users.id, email: users.email, createdAt: users.createdAt };
  return {
    createRegistration(user, session) {
      return db.transaction(async (tx) => {
        const [created] = await tx.insert(users)
          .values(user)
          .onConflictDoNothing({ target: users.email })
          .returning(userColumns);
        if (!created) return null;

        await tx.insert(refreshSessions).values({ ...session, userId: created.id });
        return created;
      });
    },

    async findByEmail(email) {
      const [user] = await db.select({ ...userColumns, passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.email, email));
      return user ?? null;
    },

    async createSession(userId, session) {
      await db.insert(refreshSessions).values({ ...session, userId });
    },

    async findActiveUser({ userId, sessionId }, now) {
      const [user] = await db.select(userColumns)
        .from(refreshSessions)
        .innerJoin(users, eq(users.id, refreshSessions.userId))
        .where(and(eq(refreshSessions.id, sessionId), eq(refreshSessions.userId, userId), gt(refreshSessions.expiresAt, now)));
      return user ?? null;
    },

    withLockedSession({ userId, sessionId }, work) {
      return db.transaction(async (tx) => {
        const sessionCondition = and(eq(refreshSessions.id, sessionId), eq(refreshSessions.userId, userId));
        const [session] = await tx.select({ tokenHash: refreshSessions.tokenHash, expiresAt: refreshSessions.expiresAt })
          .from(refreshSessions)
          .where(sessionCondition)
          .for('update');
        if (!session) return null;

        return work({
          ...session,
          async revoke() {
            await tx.delete(refreshSessions).where(sessionCondition);
          },
          async rotate(tokenHash) {
            await tx.update(refreshSessions).set({ tokenHash }).where(sessionCondition);
          },
        });
      });
    },
  };
}
