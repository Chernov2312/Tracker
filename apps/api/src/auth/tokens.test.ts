import { randomBytes, randomUUID } from 'node:crypto';
import { decodeJwt, jwtVerify } from 'jose';
import { describe, expect, it } from 'vitest';
import { createTokenService } from './tokens.js';

const accessKey = randomBytes(32);
const refreshKey = randomBytes(32);
const tokens = createTokenService(accessKey.toString('base64url'), refreshKey.toString('base64url'));
const userId = randomUUID();
const sessionId = randomUUID();

describe('JWT tokens', () => {
  it('signs distinct access and refresh JWTs with separate keys and lifetimes', async () => {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const { accessToken, refreshToken } = await tokens.issue(userId, sessionId, expiresAt);
    const { payload } = await jwtVerify(accessToken, accessKey, {
      algorithms: ['HS256'],
      issuer: 'session-tracker',
      audience: 'session-tracker-api',
      typ: 'at+jwt',
    });

    expect(payload.sub).toBe(userId);
    expect(payload.sid).toBe(sessionId);
    expect(payload.exp).toBe(payload.iat! + 15 * 60);
    expect(decodeJwt(refreshToken).exp).toBe(Math.floor(expiresAt.getTime() / 1000));
    expect(await tokens.verifyRefresh(refreshToken)).toEqual({ userId, sessionId });
    expect(await tokens.verifyRefresh(accessToken)).toBeNull();
    expect(await tokens.verifyAccess(accessToken)).toEqual({ userId, sessionId });
    expect(await tokens.verifyAccess(refreshToken)).toBeNull();
    await expect(jwtVerify(refreshToken, accessKey, { algorithms: ['HS256'] })).rejects.toThrow();
  });

  it('rejects expired tokens, malformed input and tokens signed with another key', async () => {
    const expired = await tokens.issue(userId, sessionId, new Date(Date.now() - 60_000));
    const otherTokens = createTokenService(accessKey.toString('base64url'), randomBytes(32).toString('base64url'));
    const { refreshToken: foreign } = await otherTokens.issue(userId, sessionId, new Date(Date.now() + 60_000));

    expect(await tokens.verifyRefresh(expired.refreshToken)).toBeNull();
    expect(await tokens.verifyRefresh(foreign)).toBeNull();
    expect(await tokens.verifyRefresh('not-a-jwt')).toBeNull();
  });

  it('requires separate signing keys of at least 32 bytes', () => {
    const key = accessKey.toString('base64url');
    expect(() => createTokenService(undefined, key)).toThrow('JWT_ACCESS_SECRET');
    expect(() => createTokenService(key, 'short')).toThrow('JWT_REFRESH_SECRET');
    expect(() => createTokenService(key, key)).toThrow('different');
  });
});
