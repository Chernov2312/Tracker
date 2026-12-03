import { describe, expect, it, vi } from 'vitest';
import { createAuthService, type AuthStore, type AuthTokens } from './service.js';

describe('auth service', () => {
  it('registers, rotates and revokes a session through the storage contract', async () => {
    const createdAt = new Date('2026-12-02T00:00:00.000Z');
    let storedSession: Parameters<AuthStore['createRegistration']>[1] | undefined;
    let userId: string | undefined;
    const store: AuthStore = {
      findByEmail: vi.fn(),
      createSession: vi.fn(),
      findActiveUser: vi.fn(),
      async createRegistration(user, session) {
        userId = user.id;
        storedSession = session;
        return { ...user, createdAt };
      },
      async withLockedSession(identity, work) {
        const session = storedSession;
        if (!session || identity.userId !== userId || identity.sessionId !== session.id) return null;

        return work({
          ...session,
          async rotate(tokenHash) {
            storedSession = { ...session, tokenHash };
          },
          async revoke() {
            storedSession = undefined;
          },
        });
      },
    };
    const tokens: AuthTokens = {
      verifyAccess: vi.fn(),
      issue: vi.fn()
        .mockResolvedValueOnce({ accessToken: 'first-access', refreshToken: 'first-refresh' })
        .mockResolvedValueOnce({ accessToken: 'second-access', refreshToken: 'second-refresh' }),
      async verifyRefresh() {
        return userId && storedSession ? { userId, sessionId: storedSession.id } : null;
      },
    };
    const hashPassword = vi.fn().mockResolvedValue('password-hash');
    const auth = createAuthService(store, tokens, { hashPassword, verifyPassword: vi.fn() });
    const email = 'student@example.com';

    const registration = await auth.register({ email, password: 'secret123' });
    expect(hashPassword).toHaveBeenCalledWith('secret123');
    expect(registration?.user).toEqual({ id: userId, email, createdAt: createdAt.toISOString() });
    expect(registration?.refreshToken).toBe('first-refresh');
    await expect(auth.refresh('first-refresh')).resolves.toEqual({
      accessToken: 'second-access',
      refreshToken: 'second-refresh',
      expiresAt: registration?.expiresAt,
    });
    await expect(auth.refresh('first-refresh')).resolves.toBeNull();
    expect(storedSession).toBeUndefined();
    await expect(auth.refresh('second-refresh')).resolves.toBeNull();
  });
});
