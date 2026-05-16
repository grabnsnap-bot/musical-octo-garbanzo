import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, clearAuthToken, loadAuthToken, setAuthToken } from "./api";

type AuthUser = { username: string; has_signature: boolean } | null;

type Ctx = {
  ready: boolean;
  user: AuthUser;
  pinVerified: boolean;
  setPinVerified: (v: boolean) => void;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<AuthUser>(null);
  const [pinVerified, setPinVerified] = useState(false);

  const bootstrap = useCallback(async () => {
    try {
      const t = await loadAuthToken();
      if (t) {
        try {
          const me = await api.me();
          setUser(me);
          setPinVerified(true);
        } catch {
          await clearAuthToken();
          setUser(null);
        }
      }
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const signIn = useCallback(async (username: string, password: string) => {
    const res = await api.login(username, password);
    await setAuthToken(res.access_token);
    const me = await api.me();
    setUser(me);
  }, []);

  const signOut = useCallback(async () => {
    await clearAuthToken();
    setUser(null);
    setPinVerified(false);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const me = await api.me();
      setUser(me);
    } catch {
      // ignore
    }
  }, []);

  return (
    <AuthCtx.Provider value={{ ready, user, pinVerified, setPinVerified, signIn, signOut, refresh }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
