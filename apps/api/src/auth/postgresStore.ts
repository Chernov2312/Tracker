import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { refreshSessions, users } from '../db/schema.js';
import type { AuthStore } from './service.js';

export function createPostgresAuthStore(db: Db): AuthStore {
  return {
    createRegistration(user, session) {
      return db.transaction(async (tx) => {
        const [created] = await tx.insert(users)
          .values(user)
          .onConflictDoNothing({ target: users.email })
          .returning({ id: users.id, email: users.email, createdAt: users.createdAt });
        if (!created) return null;

        await tx.insert(refreshSessions).values({ ...session, userId: created.id });
        return created;
      });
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
