import type { BudgetDB, Category, Group, IncomeLine } from './schema';
import type { PlanKey } from '../domain/budget';
import { uid } from '../domain/period';

// Template anggaran awal, sama dengan v3 (DEF). share = porsi saran dari gaji bersih.
export const DEFAULT_INCOME = ['Gaji pokok', 'Tunjangan', 'Uang makan & transport', 'Potongan (BPJS, pajak)'];
export const DEFAULT_POS: [string, Group, number][] = [
  ['Kos / sewa', 'Kebutuhan', 0.2], ['Listrik', 'Kebutuhan', 0.03], ['Makan', 'Kebutuhan', 0.18], ['Transport', 'Kebutuhan', 0.04],
  ['Internet / pulsa', 'Kebutuhan', 0.015], ['Kebutuhan harian (sabun, dll)', 'Kebutuhan', 0.025], ['Laundry', 'Kebutuhan', 0.01],
  ['Hiburan / jajan / nongkrong', 'Keinginan', 0.15], ['Cicilan', 'Keinginan', 0], ['Olahraga / hobi', 'Keinginan', 0],
  ['Dana darurat / tabungan', 'Tabungan', 0.15], ['Investasi', 'Tabungan', 0.05],
];

/** Susun anggaran dari gaji bersih (salary 0 = isi sendiri). Mengganti pemasukan & pos yang ada. */
export async function applySuggestion(db: BudgetDB, salary: number, payday = 1) {
  const round = (s: number) => Math.round((salary * s) / 10000) * 10000;
  const inc: IncomeLine[] = DEFAULT_INCOME.map((name, i) => ({ id: uid() + i, name, planNow: i ? 0 : salary, planLater: i ? 0 : salary, isDeduction: i === 3, order: i }));
  const cats: Category[] = DEFAULT_POS.map(([name, group, share], i) => ({ id: uid() + i, name, group, suggestShare: share, planNow: round(share), planLater: round(share), order: i }));
  await db.transaction('rw', db.incomeLines, db.categories, db.settings, async () => {
    await db.incomeLines.clear(); await db.categories.clear();
    await db.incomeLines.bulkAdd(inc); await db.categories.bulkAdd(cats);
    await db.settings.bulkPut([{ key: 'payday', value: payday }, { key: 'planActive', value: 'now' }]);
  });
}

const field = (p: PlanKey) => (p === 'later' ? 'planLater' : 'planNow');

export const setPlanValue = (db: BudgetDB, table: 'categories' | 'incomeLines', id: string, p: PlanKey, v: number) =>
  db.table(table).update(id, { [field(p)]: Math.max(0, Math.round(v)) });

/** Simpan pos baru/ubah. Ganti nama ikut mengganti nama kategori di transaksi lama supaya riwayat tetap terhubung. */
export async function savePos(db: BudgetDB, pos: Omit<Category, 'id' | 'order'> & { id?: string }) {
  const name = pos.name.trim();
  if (!name) throw new Error('Nama pos belum diisi.');
  return db.transaction('rw', db.categories, db.transactions, async () => {
    const dup = await db.categories.filter(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== pos.id).first();
    if (dup) throw new Error('Nama pos sudah dipakai.');
    if (pos.id) {
      const old = await db.categories.get(pos.id);
      if (old && old.name !== name) await db.transactions.where('categoryName').equals(old.name).modify({ categoryName: name });
      await db.categories.update(pos.id, { ...pos, name });
      return pos.id;
    }
    const order = ((await db.categories.orderBy('order').last())?.order ?? -1) + 1;
    const id = uid();
    await db.categories.add({ ...pos, name, id, order });
    return id;
  });
}

/** Hapus pos. Transaksinya tetap ada (muncul di peringatan "tanpa anggaran"). */
export async function deletePos(db: BudgetDB, id: string) {
  const row = await db.categories.get(id);
  await db.categories.delete(id);
  return row ? () => db.categories.add(row) : undefined;
}

export const setSetting = (db: BudgetDB, key: string, value: unknown) => db.settings.put({ key, value });
