import { createHash, randomUUID } from 'node:crypto';
import type { RegisterInput, RegisterResponse, UserDto } from '@tracker/shared';

const REFRESH_TTL = 7 * 24 * 60 * 60;

type TokenPair = { accessToken: string; refreshToken: string };
type IssuedSession = TokenPair & { expiresAt: Date };
type Registration = RegisterResponse & { refreshToken: string; expiresAt: Date };
type SessionIdentity = { userId: string; sessionId: string };
type NewUser = { id: string; email: string; passwordHash: string };
type CreatedUser = Pick<UserDto, 'id' | 'email'> & { createdAt: Date };
type NewSession = { id: string; tokenHash: string; expiresAt: Date };
type LockedSession = {
  tokenHash: string;
  expiresAt: Date;
  revoke: () => Promise<void>;
  rotate: (tokenHash: string) => Promise<void>;
};

export interface AuthStore {
  /** Creates the user and session atomically. Returns null on an email conflict. */
  createRegistration: (user: NewUser, session: NewSession) => Promise<CreatedUser | null>;
  /** Serializes work for the session and commits its changes when the callback succeeds. */
  withLockedSession: <Result>(
    identity: SessionIdentity,
    work: (session: LockedSession) => Promise<Result>,
  ) => Promise<Result | null>;
}

export interface AuthTokens {
  issue: (userId: string, sessionId: string, expiresAt: Date) => Promise<TokenPair>;
  verifyRefresh: (refreshToken: string) => Promise<SessionIdentity | null>;
}

export interface AuthService {
  register: (input: RegisterInput) => Promise<Registration | null>;
  refresh: (refreshToken: string) => Promise<IssuedSession | null>;
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function createAuthService(
  store: AuthStore,
  tokens: AuthTokens,
  hashPassword: (password: string) => Promise<string>,
): AuthService {
  return {
    async register({ email, password }) {
      const passwordHash = await hashPassword(password);
      const userId = randomUUID();
      const sessionId = randomUUID();
      const expiresAt = new Date((Math.floor(Date.now() / 1000) + REFRESH_TTL) * 1000);
      const pair = await tokens.issue(userId, sessionId, expiresAt);
      const user = await store.createRegistration(
        { id: userId, email, passwordHash },
        { id: sessionId, tokenHash: hashToken(pair.refreshToken), expiresAt },
      );
      if (!user) return null;

      return {
        user: { id: user.id, email: user.email, createdAt: user.createdAt.toISOString() },
        accessToken: pair.accessToken,
        refreshToken: pair.refreshToken,
        expiresAt,
      };
    },

    async refresh(token) {
      const identity = await tokens.verifyRefresh(token);
      if (!identity) return null;

      return store.withLockedSession(identity, async (session) => {
        if (session.expiresAt.getTime() <= Date.now()) return null;
        if (session.tokenHash !== hashToken(token)) {
          await session.revoke();
          return null;
        }

        const pair = await tokens.issue(identity.userId, identity.sessionId, session.expiresAt);
        await session.rotate(hashToken(pair.refreshToken));
        return { ...pair, expiresAt: session.expiresAt };
      });
    },
  };
}
