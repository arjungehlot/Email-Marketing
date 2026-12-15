import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api.js';
import { MODULE_KEYS } from '../utils/modules.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('mailflow_token'));

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
    } catch {
      localStorage.removeItem('mailflow_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (localStorage.getItem('mailflow_token')) refresh();
  }, [refresh]);

  const authenticate = async (path, body) => {
    const { data } = await api.post(path, body);
    localStorage.setItem('mailflow_token', data.token);
    setUser(data.user);
  };

  const isSuperAdmin = user?.role === 'superadmin';
  const can = (mod) => isSuperAdmin || (user?.permissions ?? MODULE_KEYS).includes(mod);

  const value = {
    user,
    isSuperAdmin,
    can,
    loading,
    setUser,
    refresh,
    login: (b) => authenticate('/auth/login', b),
    register: async (b) => {
      const { data } = await api.post('/auth/register', b);
      if (data.pending) return data; // waiting for administrator approval - no session yet
      localStorage.setItem('mailflow_token', data.token);
      setUser(data.user);
      return data;
    },
    logout: () => {
      localStorage.removeItem('mailflow_token');
      setUser(null);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
