import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { BudgetDB } from '../src/db/schema';
import { importV3, migrateFromLocalStorage, patchV3Accounts, v3ToV4, V3_KEYS } from '../src/db/migrate-v3';

const v3 = {
  app: 'budget-bulanan', ver: 3,
  tx: {
    a1: { t: 'in', amt: 7500000, cat: 'Gaji pokok', pay: 'Transfer', note: 'Gaji', d: '2026-12-01', ts: 1 },
    a2: { t: 'out', amt: 60000, cat: 'Makan', pay: 'Tunai', note: '', d: '2026-12-15', ac: 'r1', ts: 2 },
  },
  mv: { m1: { from: 'r1', to: 'r2', amt: 500000, d: '2026-12-01', ts: 3, tag: 'gaji-2026-12', items: [{ n: 'Dana darurat', v: 500000 }] } },
  inv: { i1: { j: 'Beli', ins: 'Saham', kode: 'bbca', plat: 'Ajaib', q: '2', v: 1800000, d: '2026-12-02', ac: 'r2', ts: 4 } },
  prices: { bbca: 9500 },
  budget: {
    phase: 'pg3', payday: 25, warnPct: 90, efMonths: 6,
    inc: [{ n: 'Gaji pokok', pg2: 7500000, pg3: 8000000 }, { n: 'Potongan', pg2: 100000, pg3: 100000, minus: true }],
    pos: [{ n: 'Makan', k: 'Kebutuhan', s: 0.18, pg2: 1350000, pg3: 1400000 }, { n: 'Dana darurat', k: 'Tabungan', pg2: 500000, pg3: 0, ac: 'r2', goal: 'g1' }],
    acc: [{ id: 'r1', n: 'BCA', role: '', adm: 15000, admD: 5, admFrom: '2026-11-01' }, { id: 'r2', n: 'Jago', role: 'darurat' }],
    goals: [{ id: 'g1', type: 'motor', n: 'Motor', price: 25000000, dp: 20, months: 18, infl: 3.5, ret: 4, saved0: 0, cuts: { Hiburan: 50 }, phase: 'pg2' }],
  },
};

let db: BudgetDB;
beforeEach(async () => { db = new BudgetDB('test-' + Math.random()); await db.open(); });

describe('v3ToV4', () => {
  it('memetakan semua tabel', () => {
    const d = v3ToV4(v3, { pin: 'abc123' });
    expect(d.transactions).toHaveLength(2);
    expect(d.transactions[1]).toMatchObject({ id: 'a2', type: 'out', amount: 60000, categoryName: 'Makan', payMethod: 'Tunai', accountId: 'r1' });
    expect(d.transfers[0].items).toEqual([{ name: 'Dana darurat', amount: 500000 }]);
    expect(d.investmentTx[0]).toMatchObject({ kind: 'Beli', code: 'BBCA', qty: 2, amount: 1800000 });
    expect(d.prices).toEqual([{ code: 'BBCA', price: 9500 }]);
    expect(d.incomeLines[1]).toMatchObject({ isDeduction: true, planLater: 100000 });
    expect(d.categories[0]).toMatchObject({ group: 'Kebutuhan', planNow: 1350000, suggestShare: 0.18 });
    expect(d.categories[1]).toMatchObject({ accountId: 'r2', goalId: 'g1' });
    expect(d.accounts[0]).toMatchObject({ adminFee: 15000, adminDay: 5, adminFrom: '2026-11-01' });
    expect(d.goals[0]).toMatchObject({ downPaymentPct: 20, plan: 'now', cuts: { Hiburan: 50 } });
    const s = Object.fromEntries(d.settings.map(x => [x.key, x.value]));
    expect(s).toMatchObject({ payday: 25, planActive: 'later', warnPct: 90, efMonths: 6, pinHash: 'abc123' });
  });
  it('menolak file yang bukan data v3', () => {
    expect(() => v3ToV4({ foo: 1 })).toThrow();
  });
});

describe('importV3 / migrateFromLocalStorage', () => {
  it('migrasi sekali dari localStorage, data lama tidak disentuh', async () => {
    const store: Record<string, string> = { [V3_KEYS.data]: JSON.stringify(v3), [V3_KEYS.tutorial]: '1' };
    const ls = { getItem: (k: string) => store[k] ?? null };
    expect(await migrateFromLocalStorage(db, ls)).toEqual({ transactions: 2, categories: 2 });
    expect(await db.transactions.where('date').between('2026-12-01', '2026-12-31', true, true).count()).toBe(2);
    expect((await db.settings.get('tutorialDone'))?.value).toBe('1');
    expect(store[V3_KEYS.data]).toBeTruthy();
    expect(await migrateFromLocalStorage(db, ls)).toBeNull(); // tidak jalan dua kali
  });
  it('gagal = tidak ada yang berubah', async () => {
    await importV3(db, v3);
    const bad = { ...v3, tx: { x: { t: 'out', amt: 1, d: '2026-12-01' }, y: { t: 'out', amt: 1, d: '2026-12-01' } }, budget: { pos: [{ n: 'A' }, { n: 'B' }], acc: [{ id: 'dup' }, { id: 'dup' }] } };
    await expect(importV3(db, bad)).rejects.toThrow();
    expect(await db.transactions.count()).toBe(2);
    expect(await db.accounts.count()).toBe(2);
  });
});

// Uji dengan file cadangan asli (lokal saja, folder fixtures tidak di-commit).
const dir = new URL('./fixtures/', import.meta.url);
const files = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')) : [];
describe.skipIf(!files.length)('file cadangan asli', () => {
  it.each(files)('%s terbaca utuh', async f => {
    const o = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    const res = await importV3(db, o);
    expect(res.transactions).toBe(Object.keys(o.tx).length);
    expect(res.categories).toBe((o.budget?.pos || []).length);
  });
});

describe('rekening v3 (perbaikan 4b)', () => {
  const v3 = { app: 'budget-bulanan', tx: {}, budget: { payAc: 'a1', sisaAc: 'a2', admDone: ['a1-2026-11'],
    acc: [{ id: 'a1', n: 'BRI', adm: 12500, admD: 25, admFrom: '2026-11-01', base: 2_350_000, bts: 1_765_000_000_000 }, { id: 'a2', n: 'BSI' }] } };
  const ls = (o: unknown) => ({ getItem: (k: string) => (k === V3_KEYS.data ? JSON.stringify(o) : null) });

  it('migrasi baru membawa saldo, rekening gaji/sisa, dan admin yang sudah dicatat', () => {
    const d = v3ToV4(v3);
    expect(d.accounts[0]).toMatchObject({ balanceBase: 2_350_000, balanceAt: 1_765_000_000_000, adminFee: 12500 });
    expect(d.accounts[1].balanceBase).toBeUndefined();
    const s = Object.fromEntries(d.settings.map(x => [x.key, x.value]));
    expect(s).toMatchObject({ payAccountId: 'a1', restAccountId: 'a2', adminDone: ['a1-2026-11'] });
  });

  it('perbaikan sekali jalan untuk pengguna yang sudah migrasi, tanpa menimpa isian v4', async () => {
    const db = new BudgetDB('p-' + Math.random());
    await db.accounts.bulkAdd([{ id: 'a1', name: 'BRI', role: '', adminFee: 12500 }, { id: 'a2', name: 'BSI', role: '', adminFee: 0, balanceBase: 99, balanceAt: 1 }]);
    await db.settings.bulkPut([{ key: 'migratedFromV3At', value: 1 }, { key: 'restAccountId', value: 'a1' }]);
    expect(await patchV3Accounts(db, ls(v3))).toBe(3); // saldo a1, payAccountId, adminDone
    expect(await db.accounts.get('a1')).toMatchObject({ balanceBase: 2_350_000 });
    expect((await db.accounts.get('a2'))!.balanceBase).toBe(99);
    expect((await db.settings.get('restAccountId'))!.value).toBe('a1');
    expect(await patchV3Accounts(db, ls(v3))).toBe(0); // hanya sekali
  });

  it('tidak jalan untuk pengguna baru (tidak migrasi dari v3)', async () => {
    const db = new BudgetDB('p-' + Math.random());
    expect(await patchV3Accounts(db, ls(v3))).toBe(0);
    expect(await db.settings.get('v3AccountsPatched')).toBeUndefined();
  });
});
