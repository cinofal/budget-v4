import type { BudgetDB } from './schema';

// Kunci layar, bukan enkripsi: yang disimpan hanya hash SHA-256 dari salt acak + PIN (sama dengan v3).
// v3 menyimpan JSON '{"salt","hash"}' sebagai string; migrasi memindahkannya apa adanya.
export interface PinCfg { salt: string; hash: string }

const hex = (a: ArrayBuffer | Uint8Array) => [...new Uint8Array(a)].map(b => b.toString(16).padStart(2, '0')).join('');
export const pinHash = async (salt: string, pin: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin)));
export const validPin = (pin: string) => /^\d{4,6}$/.test(pin);

export async function getPin(db: BudgetDB): Promise<PinCfg | null> {
  const v = (await db.settings.get('pinHash'))?.value;
  if (!v) return null;
  try {
    const c = typeof v === 'string' ? JSON.parse(v) : v;
    return c && c.salt && c.hash ? c : null;
  } catch { return null; }
}

export async function setPin(db: BudgetDB, pin: string) {
  if (!validPin(pin)) throw new Error('PIN harus 4–6 angka.');
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  await db.settings.put({ key: 'pinHash', value: { salt, hash: await pinHash(salt, pin) } });
}

export const removePin = (db: BudgetDB) => db.settings.delete('pinHash');
export const checkPin = async (c: PinCfg, pin: string) => (await pinHash(c.salt, pin)) === c.hash;
