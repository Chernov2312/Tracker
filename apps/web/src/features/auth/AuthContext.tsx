import { RefreshResponseSchema, type UserDto, UserDtoSchema } from '@tracker/shared';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthSession {
  accessToken: string;
  user?: UserDto | null;
}

interface AuthContextValue {
  status: AuthStatus;
  accessToken: string | null;
  user: UserDto | null;
  setSession: (session: AuthSession) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

let pendingRefresh: Promise<string | null> | undefined;

function deduplicatedRefresh(): Promise<string | null> {
  pendingRefresh ??= fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'same-origin',
  })
    .then(async (response) => {
      if (!response.ok) return null;
      const parsed = RefreshResponseSchema.safeParse(await response.json().catch(() => null));
      return parsed.success ? parsed.data.accessToken : null;
    })
    .catch(() => null)
    .finally(() => {
      pendingRefresh = undefined;
    });

  return pendingRefresh;
}

async function fetchCurrentUser(accessToken: string, signal?: AbortSignal): Promise<UserDto | null> {
  try {
    const response = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json().catch(() => null)) as { user?: unknown } | unknown;
    const candidate =
      body && typeof body === 'object' && 'user' in body ? (body as { user: unknown }).user : body;
    const parsed = UserDtoSchema.safeParse(candidate);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

interface AuthProviderProps {
  children: ReactNode;
  initialStatus?: AuthStatus;
  initialUser?: UserDto | null;
}

export function AuthProvider({
  children,
  initialStatus = 'loading',
  initialUser = null,
}: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>(initialStatus);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserDto | null>(initialUser);

  useEffect(() => {
    if (initialStatus !== 'loading') {
      return;
    }

    let disposed = false;
    const controller = new AbortController();

    async function restoreSession() {
      const nextToken = await deduplicatedRefresh();
      if (disposed) {
        return;
      }

      if (!nextToken) {
        setAccessToken(null);
        setUser(null);
        setStatus('unauthenticated');
        return;
      }

      const nextUser = await fetchCurrentUser(nextToken, controller.signal);
      if (disposed) {
        return;
      }

      setAccessToken(nextToken);
      setUser(nextUser);
      setStatus('authenticated');
    }

    void restoreSession();

    return () => {
      disposed = true;
      controller.abort();
    };
  }, [initialStatus]);

  const setSession = useCallback((session: AuthSession) => {
    setAccessToken(session.accessToken);
    setUser(session.user ?? null);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      });
    } catch {
      // Clear local session even if the logout endpoint is unavailable.
    } finally {
      setAccessToken(null);
      setUser(null);
      setStatus('unauthenticated');
    }
  }, [accessToken]);

  return (
    <AuthContext.Provider value={{ status, accessToken, user, setSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
