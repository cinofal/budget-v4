import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { parseQuick } from '../src/domain/quickEntry';
import { BudgetDB } from '../src/db/schema';
import { addTransaction, deleteTransaction, getLastPay } from '../src/db/tx';

const ctx = { categories: [{ name: 'Makan' }, { name: 'Transport' }, { name: 'Hiburan / jajan / nongkrong' }], accounts: [{ id: 'r1', name: 'BCA' }], lastPay: 'Tunai' };

describe('parseQuick', () => {
  it('makan siang 25rb qris', () => {
    expect(parseQuick('makan siang 25rb qris', ctx)).toEqual({ type: 'out', amount: 25000, categoryName: 'Makan', payMethod: 'QRIS', note: 'Makan siang', accountId: undefined });
  });
  it('kategori ditebak dari kata kunci ikon', () => {
    expect(parseQuick('ojol ke kantor 18rb gopay', ctx)).toMatchObject({ categoryName: 'Transport', payMethod: 'GoPay', amount: 18000 });
    expect(parseQuick('kopi 30k', ctx)).toMatchObject({ categoryName: 'Hiburan / jajan / nongkrong', payMethod: 'Tunai' });
  });
  it('pemasukan dan transfer bank', () => {
    expect(parseQuick('gaji 7,5jt bca', ctx)).toMatchObject({ type: 'in', amount: 7500000, categoryName: 'Gaji', payMethod: 'Transfer BCA', accountId: 'r1' });
  });
  it('tanpa angka = jumlah 0, kategori Lainnya', () => {
    expect(parseQuick('sesuatu', ctx)).toMatchObject({ amount: 0, categoryName: 'Lainnya' });
  });
});

describe('simpan / hapus + urungkan', () => {
  it('urungkan simpan dan urungkan hapus', async () => {
    const db = new BudgetDB('q-' + Math.random());
    const a = await addTransaction(db, { type: 'out', amount: 25000, categoryName: 'Makan', payMethod: 'QRIS', note: 'Makan siang' });
    expect(await getLastPay(db)).toBe('QRIS');
    await a.undo();
    expect(await db.transactions.count()).toBe(0);
    const b = await addTransaction(db, { type: 'out', amount: 60000, categoryName: 'Makan', payMethod: 'Tunai', note: '' });
    const d = await deleteTransaction(db, b.row.id);
    expect(await db.transactions.count()).toBe(0);
    await d!.undo();
    expect(await db.transactions.get(b.row.id)).toEqual(b.row);
  });
  it('jumlah 0 ditolak', async () => {
    const db = new BudgetDB('q-' + Math.random());
    await expect(addTransaction(db, { type: 'out', amount: 0, categoryName: 'X', payMethod: 'QRIS', note: '' })).rejects.toThrow();
  });
});
