import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { disconnectSocket, getSocket, reconnectSocketWithToken } from '../services/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('minetwin_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const verifySession = useCallback(async () => {
    const token = localStorage.getItem('minetwin_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      localStorage.setItem('minetwin_user', JSON.stringify(data.user));
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.removeItem('minetwin_token');
        localStorage.removeItem('minetwin_user');
        setUser(null);
      } else {
        console.error('Unable to verify saved session:', error);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  useEffect(() => {
    const socket = getSocket();
    const onRbacUpdated = () => {
      if (localStorage.getItem('minetwin_token')) {
        verifySession();
      }
    };
    socket.on('rbac:updated', onRbacUpdated);
    return () => {
      socket.off('rbac:updated', onRbacUpdated);
    };
  }, [verifySession]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('minetwin_token', data.token);
    localStorage.setItem('minetwin_user', JSON.stringify(data.user));
    reconnectSocketWithToken();
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore logout transport errors
    }
    disconnectSocket();
    localStorage.removeItem('minetwin_token');
    localStorage.removeItem('minetwin_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser: verifySession, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
