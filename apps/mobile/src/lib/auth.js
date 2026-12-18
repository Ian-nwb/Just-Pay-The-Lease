import { createContext, use, useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi, session, setSessionExpiredHandler } from './api';

const AuthContext = createContext(null);
export const useAuth = () => use(AuthContext);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const endSession = useCallback(async () => {
    await session.clear();
    queryClient.clear(); // never show one resident's data to the next
    setUser(null);
  }, [queryClient]);

  useEffect(() => {
    setSessionExpiredHandler(endSession);
    (async () => {
      const saved = await session.restore();
      setUser(saved);
      setReady(true);
      if (!saved) return;
      // Refresh in the background: offline keeps the saved login, a 401 ends it.
      try {
        const fresh = await authApi.me();
        setUser((current) => (current ? fresh : current));
        await session.saveUser(fresh);
      } catch { /* handled by the session-expired handler, or offline */ }
    })();
  }, [endSession]);

  const start = useCallback(async ({ token, user: nextUser }) => {
    await session.save(token, nextUser);
    setUser(nextUser);
  }, []);

  const value = useMemo(() => ({
    user,
    ready,
    /** Resolves to a two-factor challenge when a code is still needed. */
    async signIn(email, password) {
      const result = await authApi.login(email, password);
      if (result.twoFactorRequired) return { challengeToken: result.challengeToken, method: result.method || 'totp' };
      await start(result);
      return null;
    },
    async verifyCode(challengeToken, code) {
      await start(await authApi.verifyCode(challengeToken, code));
    },
    async signOut() {
      authApi.logout().catch(() => {}); // signing out must work offline too
      await endSession();
    },
  }), [user, ready, start, endSession]);

  return <AuthContext value={value}>{children}</AuthContext>;
}
