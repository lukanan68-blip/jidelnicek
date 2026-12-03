import { describe, expect, it } from 'vitest';
import { profileFromPath, storageKey } from './profile';

describe('profily podle adresy', () => {
  it('pozná /ja a /anicka (i s lomítkem, velkými písmeny a podadresou)', () => {
    expect(profileFromPath('/ja')).toBe('ja');
    expect(profileFromPath('/ja/')).toBe('ja');
    expect(profileFromPath('/Anicka')).toBe('anicka');
    expect(profileFromPath('/anicka/neco')).toBe('anicka');
    expect(profileFromPath('/')).toBeNull();
    expect(profileFromPath('/jidelnicek')).toBeNull();
  });
  it('klíče v úložišti jsou pro každý profil zvlášť', () => {
    expect(storageKey('jid.plan', 'ja')).toBe('jid.ja.plan');
    expect(storageKey('jid.plan', 'anicka')).toBe('jid.anicka.plan');
    expect(storageKey('jid.plan', null)).toBe('jid.plan');
  });
});
