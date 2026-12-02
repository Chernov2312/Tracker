import { AuthErrorSchema, RegisterResponseSchema } from '@tracker/shared';
import type { RegisterInput, RegisterResponse } from '@tracker/shared';

export type RegisterFailure = 'EMAIL_ALREADY_EXISTS' | 'INVALID_INPUT' | 'INVALID_RESPONSE' | 'REQUEST_FAILED';

type RegisterResult =
  | { success: true; data: RegisterResponse }
  | { success: false; code: RegisterFailure };

export type RegisterAccount = (input: RegisterInput) => Promise<RegisterResult>;

export const registerAccount: RegisterAccount = async (input) => {
  let response: Response;
  try {
    response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  } catch {
    return { success: false, code: 'REQUEST_FAILED' };
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = AuthErrorSchema.safeParse(body);
    if (error.success && (error.data.code === 'INVALID_INPUT' || error.data.code === 'EMAIL_ALREADY_EXISTS')) {
      return { success: false, code: error.data.code };
    }
    return { success: false, code: response.status === 409 ? 'EMAIL_ALREADY_EXISTS' : 'REQUEST_FAILED' };
  }

  if (response.status !== 201) return { success: false, code: 'INVALID_RESPONSE' };
  const result = RegisterResponseSchema.safeParse(body);
  return result.success ? { success: true, data: result.data } : { success: false, code: 'INVALID_RESPONSE' };
};
