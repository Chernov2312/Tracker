import { randomUUID } from 'node:crypto';
import { errors, jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import type { AuthTokens } from './service.js';

const ISSUER = 'session-tracker';
const ACCESS_AUDIENCE = 'session-tracker-api';
const REFRESH_AUDIENCE = 'session-tracker-refresh';
const ACCESS_TTL = 15 * 60;

const sessionClaims = z.object({ sub: z.uuid(), sid: z.uuid(), jti: z.uuid() });

function signingKey(value: string | undefined, name: string) {
  const key = Buffer.from(value ?? '', 'base64url');
  if (key.length < 32 || key.toString('base64url') !== value) {
    throw new Error(`${name} must encode at least 32 random bytes as base64url`);
  }
  return key;
}

async function verifySessionToken(token: string, key: Uint8Array, typ: string, audience: string) {
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
      typ,
      issuer: ISSUER,
      audience,
      requiredClaims: ['iat', 'exp'],
    });
    const claims = sessionClaims.safeParse(payload);
    return claims.success ? { userId: claims.data.sub, sessionId: claims.data.sid } : null;
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}

export function createTokenService(accessSecret: string | undefined, refreshSecret: string | undefined): AuthTokens {
  const accessKey = signingKey(accessSecret, 'JWT_ACCESS_SECRET');
  const refreshKey = signingKey(refreshSecret, 'JWT_REFRESH_SECRET');

  if (accessKey.equals(refreshKey)) throw new Error('JWT signing keys must be different');

  return {
    async issue(userId: string, sessionId: string, refreshExpiresAt: Date) {
      const now = Math.floor(Date.now() / 1000);
      const [accessToken, refreshToken] = await Promise.all([
        new SignJWT({ sid: sessionId })
          .setProtectedHeader({ alg: 'HS256', typ: 'at+jwt' })
          .setIssuer(ISSUER)
          .setAudience(ACCESS_AUDIENCE)
          .setSubject(userId)
          .setJti(randomUUID())
          .setIssuedAt(now)
          .setExpirationTime(now + ACCESS_TTL)
          .sign(accessKey),
        new SignJWT({ sid: sessionId })
          .setProtectedHeader({ alg: 'HS256', typ: 'rt+jwt' })
          .setIssuer(ISSUER)
          .setAudience(REFRESH_AUDIENCE)
          .setSubject(userId)
          .setJti(randomUUID())
          .setIssuedAt(now)
          .setExpirationTime(Math.floor(refreshExpiresAt.getTime() / 1000))
          .sign(refreshKey),
      ]);

      return { accessToken, refreshToken };
    },

    verifyAccess: (token) => verifySessionToken(token, accessKey, 'at+jwt', ACCESS_AUDIENCE),
    verifyRefresh: (token) => verifySessionToken(token, refreshKey, 'rt+jwt', REFRESH_AUDIENCE),
  };
}
