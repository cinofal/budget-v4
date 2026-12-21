import { DATA_TABLES, type BudgetDB, type Transaction } from './schema';
import { importV3, V3_KEYS } from './migrate-v3';
import { monthLabel, txPeriod } from '../domain/budget';
import { normPayday, today } from '../domain/period';

// File cadangan v4: { app, schema: 4, exportedAt, data: { tabel: baris[] } }. Pulihkan juga menerima file v3.
const KEEP = ['pinHash', 'tutorialDone'] as const; // milik HP ini, tidak ikut ditimpa saat pulihkan

export async function exportV4(db: BudgetDB) {
  const data: Record<string, unknown[]> = {};
  for (const t of DATA_TABLES) data[t] = await db.table(t).toArray();
  data.settings = (data.settings as { key: string }[]).filter(s => !(KEEP as readonly string[]).includes(s.key));
  return { app: 'budget-bulanan', schema: 4, exportedAt: new Date().toISOString(), data };
}

export const backupName = () => `budget-cadangan-${today()}.json`;

/** Cek isi file sebelum menimpa: kembalikan ringkasan, atau lempar error kalau bukan cadangan aplikasi ini. */
export function inspectBackup(o: any) {
  if (o?.app !== 'budget-bulanan') throw new Error('bukan cadangan');
  if (o.schema === 4 && o.data && Array.isArray(o.data.transactions)) return { version: 4, transactions: o.data.transactions.length, savedAt: o.exportedAt as string | undefined };
  if (typeof o.tx === 'object' && o.tx) return { version: 3, transactions: Object.keys(o.tx).length, savedAt: o.saved as string | undefined };
  throw new Error('bukan cadangan');
}

/** Ganti seluruh isi DB dengan file cadangan. Atomik; PIN dan status tutorial HP ini tetap. */
export async function restoreBackup(db: BudgetDB, o: any) {
  const info = inspectBackup(o);
  const keep = (await db.settings.bulkGet([...KEEP])).filter(Boolean) as { key: string; value: unknown }[];
  if (info.version === 3) {
    await importV3(db, o);
    await db.settings.bulkPut(keep);
    return info;
  }
  await db.transaction('rw', DATA_TABLES.map(t => db.table(t)), async () => {
    for (const t of DATA_TABLES) {
      const rows = o.data[t];
      if (rows !== undefined && !Array.isArray(rows)) throw new Error('bukan cadangan');
      await db.table(t).clear();
      await db.table(t).bulkAdd(rows || []);
    }
    await db.settings.bulkPut([...keep, { key: 'schemaVersion', value: 4 }]);
  });
  return info;
}

/** CSV transaksi, kolom sama dengan v3 (bisa dibuka di Excel / Google Sheets). */
export function csvText(txs: Transaction[], payday: number, accName: (id?: string) => string = () => '') {
  const rows = [['Tanggal', 'Periode', 'Jenis', 'Kategori', 'Keterangan', 'Jumlah', 'Metode bayar', 'Rekening']].concat(
    [...txs].sort((a, b) => a.date.localeCompare(b.date)).map(t => [
      t.date, monthLabel(txPeriod(t, normPayday(payday))), t.type === 'in' ? 'Masuk' : 'Keluar', t.categoryName, t.note, String(t.amount), t.payMethod, accName(t.accountId),
    ]));
  return rows.map(r => r.map(v => (/[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v)).join(',')).join('\n');
}

/** Hapus semua data di HP ini, termasuk data v3 lama, supaya tidak dimigrasi ulang. */
export async function wipeAll(db: BudgetDB, ls: Pick<Storage, 'removeItem'> = localStorage) {
  await db.transaction('rw', DATA_TABLES.map(t => db.table(t)), async () => {
    for (const t of DATA_TABLES) await db.table(t).clear();
    await db.settings.put({ key: 'schemaVersion', value: 4 });
  });
  for (const k of Object.values(V3_KEYS)) ls.removeItem(k);
  ls.removeItem('budget-bulanan-bakdismiss');
}

/** Atur ulang anggaran: pos dan pemasukan dikosongkan, transaksi tetap. */
export const resetBudget = (db: BudgetDB) =>
  db.transaction('rw', db.categories, db.incomeLines, async () => { await db.categories.clear(); await db.incomeLines.clear(); });

export const daysSince = (iso?: unknown) => (iso ? Math.floor((Date.now() - new Date(String(iso)).getTime()) / 864e5) : null);
