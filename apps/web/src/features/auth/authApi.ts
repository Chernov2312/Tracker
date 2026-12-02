import { AuthErrorSchema, LoginResponseSchema, MeResponseSchema, RefreshResponseSchema } from '@tracker/shared';
import type { LoginInput, LoginResponse } from '@tracker/shared';

export type LoginFailure = 'INVALID_CREDENTIALS' | 'INVALID_INPUT' | 'INVALID_RESPONSE' | 'REQUEST_FAILED';
type LoginResult = { success: true; data: LoginResponse } | { success: false; code: LoginFailure };
export type LoginAccount = (input: LoginInput) => Promise<LoginResult>;

export const loginAccount: LoginAccount = async (input) => {
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = AuthErrorSchema.safeParse(body);
      if (error.success && (error.data.code === 'INVALID_CREDENTIALS' || error.data.code === 'INVALID_INPUT')) {
        return { success: false, code: error.data.code };
      }
      return { success: false, code: response.status === 401 ? 'INVALID_CREDENTIALS' : 'REQUEST_FAILED' };
    }
    if (response.status !== 200) return { success: false, code: 'INVALID_RESPONSE' };

    const result = LoginResponseSchema.safeParse(body);
    return result.success ? { success: true, data: result.data } : { success: false, code: 'INVALID_RESPONSE' };
  } catch {
    return { success: false, code: 'REQUEST_FAILED' };
  }
};

async function loadSession(): Promise<LoginResponse | null> {
  try {
    const refreshed = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
    if (refreshed.status !== 200) return null;
    const jwt = RefreshResponseSchema.safeParse(await refreshed.json());
    if (!jwt.success) return null;

    const currentUser = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${jwt.data.accessToken}` },
    });
    if (currentUser.status !== 200) return null;
    const result = MeResponseSchema.safeParse(await currentUser.json());
    return result.success ? { ...jwt.data, ...result.data } : null;
  } catch {
    return null;
  }
}

let pendingRestore: Promise<LoginResponse | null> | undefined;

export function restoreSession() {
  // React StrictMode can subscribe twice while a refresh rotates the cookie.
  pendingRestore ??= loadSession().finally(() => { pendingRestore = undefined; });
  return pendingRestore;
}

export async function logoutSession() {
  const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  if (response.status !== 204) throw new Error('Не удалось завершить сессию на сервере');
}
