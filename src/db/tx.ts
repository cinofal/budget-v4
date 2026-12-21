import type { BudgetDB, Transaction } from './schema';
import { today, uid } from '../domain/period';

export type NewTx = Omit<Transaction, 'id' | 'ts' | 'date'> & { date?: string };

/** Simpan transaksi; kembalikan fungsi urungkan (hapus lagi). */
export async function addTransaction(db: BudgetDB, t: NewTx) {
  if (!(t.amount > 0)) throw new Error('Jumlah harus lebih dari 0');
  const row: Transaction = { ...t, id: uid(), date: t.date || today(), ts: Date.now() };
  await db.transaction('rw', db.transactions, db.settings, async () => {
    await db.transactions.add(row);
    await db.settings.put({ key: 'lastPay', value: row.payMethod });
  });
  return { row, undo: () => db.transactions.delete(row.id) };
}

/** Hapus transaksi; kembalikan fungsi urungkan (pasang lagi persis seperti semula). */
export async function deleteTransaction(db: BudgetDB, id: string) {
  const row = await db.transactions.get(id);
  if (!row) return null;
  await db.transactions.delete(id);
  return { row, undo: () => db.transactions.add(row) };
}

export const getLastPay = async (db: BudgetDB) => String((await db.settings.get('lastPay'))?.value || 'QRIS');
