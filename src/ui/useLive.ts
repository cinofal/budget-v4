import { liveQuery } from 'dexie';
import { useEffect, useState } from 'preact/hooks';

/** Hasil query Dexie yang ikut berubah saat data berubah. */
export function useLive<T>(query: () => Promise<T>, deps: unknown[] = [], initial?: T) {
  const [v, setV] = useState<T | undefined>(initial);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setV, error: () => {} });
    return () => sub.unsubscribe();
  }, deps);
  return v;
}
