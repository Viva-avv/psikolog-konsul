'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, refreshSession, setAccessToken, type AuthResponse, type LoginResponse, type Role, type User } from './api';
import { disconnectChatSocket } from './socket';

export interface RegisterData {
  fullName: string;
  email: string;
  password: string;
  role: 'USER' | 'PSYCHOLOGIST';
  acceptTerms: boolean;
}

/** Either signed in, or the password was right and an authenticator code is needed next. */
export type LoginOutcome = { user: User } | { challengeToken: string };

/** Who was signed in when the idle lock kicked in, so the lock screen can ask only for the password again. */
export interface LockedSession {
  email: string;
  fullName: string;
  role: Role;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  locked: LockedSession | null;
  login: (email: string, password: string, portal?: 'PSYCHOLOGIST') => Promise<LoginOutcome>;
  verifyTwoFactor: (challengeToken: string, code: string) => Promise<User>;
  register: (data: RegisterData) => Promise<User>;
  logout: () => Promise<void>;
  /** Ends the session on the server (refresh token revoked) and shows the lock screen. */
  lock: () => Promise<void>;
  clearLock: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState<LockedSession | null>(null);

  useEffect(() => {
    refreshSession()
      .then((res) => setUser(res?.user ?? null))
      .finally(() => setLoading(false));
  }, []);

  const handleAuth = useCallback((res: AuthResponse) => {
    setAccessToken(res.accessToken);
    setUser(res.user);
    setLocked(null);
    return res.user;
  }, []);

  const login = useCallback(
    async (email: string, password: string, portal?: 'PSYCHOLOGIST'): Promise<LoginOutcome> => {
      const res = await api<LoginResponse>('/auth/login', { method: 'POST', body: { email, password, portal } });
      if ('twoFactorRequired' in res) return { challengeToken: res.challengeToken };
      return { user: handleAuth(res) };
    },
    [handleAuth],
  );

  const verifyTwoFactor = useCallback(
    async (challengeToken: string, code: string) =>
      handleAuth(await api<AuthResponse>('/auth/login/2fa', { method: 'POST', body: { challengeToken, code } })),
    [handleAuth],
  );

  const register = useCallback(
    async (data: RegisterData) =>
      handleAuth(await api<AuthResponse>('/auth/register', { method: 'POST', body: data })),
    [handleAuth],
  );

  // Local state is cleared first so client data disappears at once, even if the network is slow or offline.
  const endSession = useCallback(async () => {
    disconnectChatSocket();
    setAccessToken(null);
    setUser(null);
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
  }, []);

  const logout = useCallback(async () => {
    setLocked(null);
    await endSession();
  }, [endSession]);

  const lock = useCallback(async () => {
    if (!user) return;
    setLocked({ email: user.email, fullName: user.fullName, role: user.role });
    await endSession();
  }, [user, endSession]);

  const clearLock = useCallback(() => setLocked(null), []);

  const refreshUser = useCallback(async () => {
    const res = await api<{ user: User }>('/users/me');
    setUser(res.user);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, locked, login, verifyTwoFactor, register, logout, lock, clearLock, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
