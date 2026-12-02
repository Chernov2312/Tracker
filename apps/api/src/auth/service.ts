import { createHash, randomUUID } from 'node:crypto';
import type { LoginInput, RegisterInput, RegisterResponse, UserDto } from '@tracker/shared';

const REFRESH_TTL = 7 * 24 * 60 * 60;

type TokenPair = { accessToken: string; refreshToken: string };
type IssuedSession = TokenPair & { expiresAt: Date };
type UserSession = RegisterResponse & { refreshToken: string; expiresAt: Date };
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
  findByEmail: (email: string) => Promise<(CreatedUser & { passwordHash: string }) | null>;
  createSession: (userId: string, session: NewSession) => Promise<void>;
  findActiveUser: (identity: SessionIdentity, now: Date) => Promise<CreatedUser | null>;
  /** Serializes work for the session and commits its changes when the callback succeeds. */
  withLockedSession: <Result>(
    identity: SessionIdentity,
    work: (session: LockedSession) => Promise<Result>,
  ) => Promise<Result | null>;
}

export interface AuthTokens {
  issue: (userId: string, sessionId: string, expiresAt: Date) => Promise<TokenPair>;
  verifyAccess: (accessToken: string) => Promise<SessionIdentity | null>;
  verifyRefresh: (refreshToken: string) => Promise<SessionIdentity | null>;
}

interface AuthPasswords {
  hashPassword: (password: string) => Promise<string>;
  verifyPassword: (password: string, hash: string | null) => Promise<boolean>;
}

export interface AuthService {
  register: (input: RegisterInput) => Promise<UserSession | null>;
  login: (input: LoginInput) => Promise<UserSession | null>;
  logout: (refreshToken: string) => Promise<void>;
  authenticate: (accessToken: string) => Promise<UserDto | null>;
  refresh: (refreshToken: string) => Promise<IssuedSession | null>;
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function toUserDto({ id, email, createdAt }: CreatedUser): UserDto {
  return { id, email, createdAt: createdAt.toISOString() };
}

export function createAuthService(
  store: AuthStore,
  tokens: AuthTokens,
  passwords: AuthPasswords,
): AuthService {
  async function issueSession(userId: string) {
    const id = randomUUID();
    const expiresAt = new Date((Math.floor(Date.now() / 1000) + REFRESH_TTL) * 1000);
    const { accessToken, refreshToken } = await tokens.issue(userId, id, expiresAt);
    return {
      session: { id, tokenHash: hashToken(refreshToken), expiresAt },
      issued: { accessToken, refreshToken, expiresAt },
    };
  }

  return {
    async register({ email, password }) {
      const passwordHash = await passwords.hashPassword(password);
      const userId = randomUUID();
      const { session, issued } = await issueSession(userId);
      const user = await store.createRegistration({ id: userId, email, passwordHash }, session);
      return user ? { user: toUserDto(user), ...issued } : null;
    },

    async login({ email, password }) {
      const user = await store.findByEmail(email);
      const matches = await passwords.verifyPassword(password, user?.passwordHash ?? null);
      if (!user || !matches) return null;

      const { session, issued } = await issueSession(user.id);
      await store.createSession(user.id, session);
      return { user: toUserDto(user), ...issued };
    },

    async logout(token) {
      const identity = await tokens.verifyRefresh(token);
      if (identity) await store.withLockedSession(identity, (session) => session.revoke());
    },

    async authenticate(token) {
      const identity = await tokens.verifyAccess(token);
      if (!identity) return null;
      const user = await store.findActiveUser(identity, new Date());
      return user ? toUserDto(user) : null;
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
