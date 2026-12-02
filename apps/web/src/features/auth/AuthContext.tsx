import type { LoginResponse, UserDto } from '@tracker/shared';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { logoutSession, restoreSession } from './authApi.js';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  accessToken: string | null;
  user: UserDto | null;
  setSession: (session: LoginResponse) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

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
    void restoreSession().then((session) => {
      if (disposed) return;
      setAccessToken(session?.accessToken ?? null);
      setUser(session?.user ?? null);
      setStatus(session ? 'authenticated' : 'unauthenticated');
    });
    return () => {
      disposed = true;
    };
  }, [initialStatus]);

  const setSession = useCallback((session: LoginResponse) => {
    setAccessToken(session.accessToken);
    setUser(session.user);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutSession();
    } catch {
      // Clear local session even if the logout endpoint is unavailable.
    } finally {
      setAccessToken(null);
      setUser(null);
      setStatus('unauthenticated');
    }
  }, []);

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
