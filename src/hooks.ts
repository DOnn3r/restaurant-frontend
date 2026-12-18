import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getCurrency, subscribeCurrency } from './config';
import { errMsg } from './api';

/** Charge des données, avec rafraîchissement automatique optionnel (pollMs). */
export function useFetch<T>(fetcher: () => Promise<T>, deps: unknown[] = [], pollMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const ref = useRef(fetcher);
  ref.current = fetcher;

  const reload = useCallback(async () => {
    try {
      setData(await ref.current());
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void reload();
    if (!pollMs) return;
    const id = setInterval(() => void reload(), pollMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, pollMs, ...deps]);

  return { data, error, loading, reload };
}

/** Se réabonne au choix de devise : toute page qui appelle money() est redessinée quand on bascule Ar / Fmg. */
export function useCurrency() {
  return useSyncExternalStore(subscribeCurrency, getCurrency);
}

/** Heure courante, rafraîchie toutes les `everyMs` : pour afficher « ouverte depuis 38 min » sans rechargement. */
export function useNow(everyMs = 30000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
