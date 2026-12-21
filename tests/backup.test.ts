import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { BudgetDB } from '../src/db/schema';
import { applySuggestion } from '../src/db/budget';
import { addTransaction } from '../src/db/tx';
import { csvText, exportV4, inspectBackup, restoreBackup, resetBudget, wipeAll } from '../src/db/backup';
import { migrateFromLocalStorage, V3_KEYS } from '../src/db/migrate-v3';
import { checkPin, getPin, pinHash, removePin, setPin } from '../src/db/pin';

const fresh = () => new BudgetDB('k-' + Math.random());
const seed = async (db: BudgetDB) => {
  await applySuggestion(db, 7500000, 25);
  await addTransaction(db, { type: 'out', amount: 25000, categoryName: 'Makan', payMethod: 'QRIS', note: 'Makan, "siang"', date: '2026-12-20' });
};

describe('cadangan', () => {
  it('ekspor v4 lalu pulihkan ke HP lain: isi sama, PIN HP tujuan tetap', async () => {
    const a = fresh(); await seed(a); await setPin(a, '1234');
    const file = JSON.parse(JSON.stringify(await exportV4(a)));
    expect(file.data.settings.some((s: any) => s.key === 'pinHash')).toBe(false);
    expect(inspectBackup(file)).toMatchObject({ version: 4, transactions: 1 });

    const b = fresh(); await setPin(b, '9999'); await addTransaction(b, { type: 'out', amount: 1, categoryName: 'X', payMethod: 'QRIS', note: '' });
    await restoreBackup(b, file);
    expect(await b.transactions.count()).toBe(1);
    expect(await b.categories.count()).toBe(12);
    expect((await b.settings.get('payday'))?.value).toBe(25);
    expect(await checkPin((await getPin(b))!, '9999')).toBe(true);
  });
  it('pulihkan file v3', async () => {
    const db = fresh();
    await restoreBackup(db, { app: 'budget-bulanan', ver: 3, tx: { a: { t: 'out', amt: 5000, cat: 'Makan', pay: 'Tunai', d: '2026-12-01' } }, budget: { pos: [{ n: 'Makan', k: 'Kebutuhan', pg2: 1, pg3: 1 }] } });
    expect(await db.transactions.count()).toBe(1);
  });
  it('file asing ditolak, data tidak berubah', async () => {
    const db = fresh(); await seed(db);
    expect(() => inspectBackup({ foo: 1 })).toThrow();
    await expect(restoreBackup(db, { app: 'budget-bulanan', schema: 4, data: { transactions: 'x' } })).rejects.toThrow();
    expect(await db.transactions.count()).toBe(1);
  });
  it('CSV sama dengan v3 (kutip untuk koma/tanda kutip)', async () => {
    const db = fresh(); await seed(db);
    const csv = csvText(await db.transactions.toArray(), 25);
    expect(csv.split('\n')[0]).toBe('Tanggal,Periode,Jenis,Kategori,Keterangan,Jumlah,Metode bayar,Rekening');
    expect(csv.split('\n')[1]).toBe('2026-12-20,Desember 2026,Keluar,Makan,"Makan, ""siang""",25000,QRIS,');
  });
  it('hapus semua juga membuang data v3 lama supaya tidak dimigrasi ulang', async () => {
    const db = fresh(); await seed(db);
    const store: Record<string, string> = { [V3_KEYS.data]: JSON.stringify({ app: 'budget-bulanan', tx: { a: { t: 'out', amt: 1, d: '2026-01-01' } } }) };
    const ls = { getItem: (k: string) => store[k] ?? null, removeItem: (k: string) => { delete store[k]; } };
    await wipeAll(db, ls);
    expect(await db.transactions.count()).toBe(0);
    expect(store[V3_KEYS.data]).toBeUndefined();
    expect(await migrateFromLocalStorage(db, ls)).toBeNull();
  });
  it('atur ulang anggaran tidak menghapus transaksi', async () => {
    const db = fresh(); await seed(db);
    await resetBudget(db);
    expect(await db.categories.count()).toBe(0);
    expect(await db.transactions.count()).toBe(1);
  });
});

describe('PIN', () => {
  it('buat, cek, hapus; PIN v3 (JSON string) tetap bisa dipakai', async () => {
    const db = fresh();
    await expect(setPin(db, '12')).rejects.toThrow();
    await setPin(db, '123456');
    const c = (await getPin(db))!;
    expect(await checkPin(c, '123456')).toBe(true);
    expect(await checkPin(c, '654321')).toBe(false);
    await removePin(db);
    expect(await getPin(db)).toBeNull();
    await db.settings.put({ key: 'pinHash', value: JSON.stringify({ salt: 'abc', hash: await pinHash('abc', '4321') }) });
    expect(await checkPin((await getPin(db))!, '4321')).toBe(true);
  });
});
