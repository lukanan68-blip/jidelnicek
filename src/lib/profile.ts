/**
 * Dva samostatné profily podle adresy: /ja a /anicka. Každý si pamatuje vlastní nastavení, historii, plán i zásoby.
 * Kořenová adresa bez profilu funguje jako dřív (původní uložená data).
 */
export type Profile = 'ja' | 'anicka' | null;

export const PROFILES: { id: Exclude<Profile, null>; label: string }[] = [
  { id: 'ja', label: 'Já' },
  { id: 'anicka', label: 'Anička' },
];

export function profileFromPath(path: string): Profile {
  const first = path.split('/').filter(Boolean)[0]?.toLowerCase();
  return first === 'ja' || first === 'anicka' ? first : null;
}

export const PROFILE: Profile = typeof location !== 'undefined' ? profileFromPath(location.pathname) : null;

/** Klíč v úložišti: 'jid.plan' → 'jid.ja.plan' (v profilu), jinak beze změny. */
export function storageKey(key: string, profile: Profile = PROFILE): string {
  return profile ? key.replace(/^jid\./, `jid.${profile}.`) : key;
}
