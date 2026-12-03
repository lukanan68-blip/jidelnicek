import { useCallback, useState } from 'react';
import { PROFILE, storageKey } from './profile';

/** useState, který si hodnotu pamatuje v prohlížeči (localStorage). Funguje i bez něj. */
export function useStored<T>(key: string, initial: T, migrate?: (v: T) => T): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      // profil „Já“ při prvním otevření převezme dosavadní uložená data z hlavní adresy
      const raw = localStorage.getItem(storageKey(key)) ?? (PROFILE === 'ja' ? localStorage.getItem(key) : null);
      if (!raw) return initial;
      const v = JSON.parse(raw) as T;
      return migrate ? migrate(v) : v;
    } catch {
      return initial;
    }
  });

  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v;
        try {
          localStorage.setItem(storageKey(key), JSON.stringify(next));
        } catch {
          /* soukromé okno apod. – nevadí */
        }
        return next;
      });
    },
    [key],
  );

  return [value, set];
}
