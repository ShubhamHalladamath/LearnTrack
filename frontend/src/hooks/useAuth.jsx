import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [hasUsers, setHasUsers] = useState(true);
  const [checking, setChecking] = useState(true);

  const checkSession = useCallback(async () => {
    try {
      const res = await api.getMe();
      setHasUsers(Boolean(res.has_users));
      setUser(res.authenticated ? res.user : null);
    } catch {
      setUser(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    checkSession();
    return () => setUnauthorizedHandler(null);
  }, [checkSession]);

  const login = useCallback(async (username, password) => {
    const res = await api.login(username, password);
    setUser(res.user);
    setHasUsers(true);
    return res.user;
  }, []);

  const register = useCallback(async (username, password) => {
    const res = await api.register(username, password);
    setUser(res.user);
    setHasUsers(true);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // clear locally even if request fails
    }
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, hasUsers, checking, login, register, logout, checkSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
