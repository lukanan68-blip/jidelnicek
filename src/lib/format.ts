import type { Unit } from '../data/ingredients';

export function todayISO(): string {
  return toISO(new Date());
}

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parse(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(iso: string, n: number): string {
  const t = new Date(parse(iso) + n * 86400000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/** Počet dní od a do b (kladné, když b je později). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parse(b) - parse(a)) / 86400000);
}

export function formatDay(iso: string): string {
  return new Date(parse(iso)).toLocaleDateString('cs-CZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatShort(iso: string): string {
  return new Date(parse(iso)).toLocaleDateString('cs-CZ', {
    day: 'numeric',
    month: 'numeric',
    timeZone: 'UTC',
  });
}

/** „dnes“, „včera“, „před 5 dny“ – n = počet dní zpět. */
export function agoLabel(n: number): string {
  if (n <= 0) return 'dnes';
  if (n === 1) return 'včera';
  if (n === 2) return 'před dvěma dny';
  return `před ${n} dny`;
}

export function fmtKc(n: number): string {
  return `${Math.round(n)} Kč`;
}

/** Jednotková cena s haléři, kde jsou: 2,99 Kč, 9,90 Kč, 130 Kč. */
export function fmtPrice(n: number): string {
  const v = n < 100 ? n.toFixed(2) : String(Math.round(n * 100) / 100);
  return `${v.replace('.', ',')} Kč`;
}

/** Částka na desetinu koruny u drobných položek: 3,5 Kč, 22,4 Kč; od 100 Kč celé. */
export function fmtKcFine(n: number): string {
  if (n >= 100) return fmtKc(n);
  const v = Math.round(n * 10) / 10;
  return `${String(v).replace('.', ',')} Kč`;
}

/** „1 člověka“, „2 lidi“, „5 lidí“: počet lidí do věty „pro …“. */
export function lidiLabel(n: number): string {
  return n === 1 ? '1 člověka' : n >= 2 && n <= 4 ? `${n} lidi` : `${n} lidí`;
}

export function fmtAmount(unit: Unit, amount: number): string {
  if (unit === 'ks') {
    const v = Math.round(amount * 10) / 10;
    return `${String(v).replace('.', ',')} ks`;
  }
  const big = unit === 'kg' ? 'kg' : 'l';
  const small = unit === 'kg' ? 'g' : 'ml';
  if (amount >= 1000) {
    const v = Math.round(amount / 10) / 100;
    return `${String(v).replace('.', ',')} ${big}`;
  }
  return `${Math.round(amount / 5) * 5 || 5} ${small}`;
}

/** „v Lidlu“, „v Albertu“…: 6. pád názvu obchodu s předložkou. */
export function inStore(store: string): string {
  const forms: Record<string, string> = {
    Albert: 'v Albertu',
    Lidl: 'v Lidlu',
    Kaufland: 'v Kauflandu',
    Billa: 'v Bille',
    Tesco: 'v Tescu',
    Globus: 'v Globusu',
    Norma: 'v Normě',
  };
  return forms[store] ?? `v ${store}`;
}

/** „den“, „dny“, „dní“ podle počtu. */
export function dnyLabel(n: number): string {
  return n === 1 ? 'den' : n >= 2 && n <= 4 ? 'dny' : 'dní';
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
