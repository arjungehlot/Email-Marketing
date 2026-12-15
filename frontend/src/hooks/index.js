import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../services/api.js';

export function useDebounce(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** GET helper with loading/error state and reload(). Re-fetches when `params` change (compared by JSON). */
export function useFetch(url, params, { enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const key = JSON.stringify(params || {});
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!enabled) return;
    const id = ++seq.current;
    setLoading(true);
    try {
      const r = await api.get(url, { params: JSON.parse(key) });
      if (id === seq.current) {
        setData(r.data);
        setError(null);
      }
    } catch (e) {
      if (id === seq.current) setError(errMsg(e));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [url, key, enabled]);

  useEffect(() => {
    load();
  }, [load]);
  return { data, loading, error, reload: load, setData };
}

/** Runs an async action with toast feedback. */
export async function act(fn, success) {
  try {
    const r = await fn();
    if (success) toast.success(typeof success === 'function' ? success(r) : success);
    return r;
  } catch (e) {
    toast.error(errMsg(e));
    return null;
  }
}
