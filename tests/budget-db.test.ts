import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { BudgetDB } from '../src/db/schema';
import { applySuggestion, deletePos, savePos } from '../src/db/budget';
import { addTransaction } from '../src/db/tx';
import { catMeta, catRows, payRows, portions } from '../src/domain/budget';

const fresh = () => new BudgetDB('b-' + Math.random());

describe('anggaran di DB', () => {
  it('saran dari gaji sama dengan v3 (dibulatkan ke 10 ribu)', async () => {
    const db = fresh();
    await applySuggestion(db, 7500000, 25);
    const c = await db.categories.orderBy('order').toArray();
    expect(c).toHaveLength(12);
    expect(c.find(x => x.name === 'Makan')).toMatchObject({ planNow: 1350000, planLater: 1350000, suggestShare: 0.18 });
    expect(c.find(x => x.name === 'Internet / pulsa')!.planNow).toBe(110000); // 112.500 -> 110.000
    expect((await db.settings.get('payday'))?.value).toBe(25);
    expect((await db.incomeLines.orderBy('order').first())!.planNow).toBe(7500000);
  });
  it('ganti nama pos ikut mengganti transaksi lama; nama ganda ditolak', async () => {
    const db = fresh();
    await applySuggestion(db, 7500000);
    await addTransaction(db, { type: 'out', amount: 50000, categoryName: 'Makan', payMethod: 'QRIS', note: '' });
    const makan = (await db.categories.where('group').equals('Kebutuhan').filter(c => c.name === 'Makan').first())!;
    await savePos(db, { ...makan, name: 'Makan & minum' });
    expect((await db.transactions.toArray())[0].categoryName).toBe('Makan & minum');
    await expect(savePos(db, { ...makan, name: 'listrik' })).rejects.toThrow('sudah dipakai');
    await expect(savePos(db, { name: '  ', group: 'Kebutuhan', planNow: 0, planLater: 0 })).rejects.toThrow();
    const id = await savePos(db, { name: 'Parkir', group: 'Kebutuhan', planNow: 50000, planLater: 0 });
    expect((await db.categories.get(id))!.order).toBe(12);
    const undo = await deletePos(db, id);
    expect(await db.categories.get(id)).toBeUndefined();
    await undo!();
    expect(await db.categories.get(id)).toBeTruthy();
  });
});

describe('rekap', () => {
  const cats = [{ id: 'a', name: 'Makan', group: 'Kebutuhan' as const, planNow: 100000, planLater: 0, order: 0 }];
  const t = (type: 'in' | 'out', amount: number, categoryName: string, payMethod = 'QRIS') => ({ id: Math.random() + '', type, amount, categoryName, payMethod, note: '', date: '2026-12-01', ts: 0 });
  const list = [t('in', 1000000, 'Gaji'), t('out', 120000, 'Makan'), t('out', 80000, 'Kopi', 'Tunai')];
  it('porsi dari pemasukan', () => {
    expect(portions(list, cats)).toEqual([
      { group: 'Kebutuhan', share: 0.12, ok: true }, { group: 'Keinginan', share: 0.08, ok: true }, { group: 'Tabungan', share: 0.8, ok: true }]);
    expect(portions([t('out', 1, 'Makan')], cats)).toBeNull();
  });
  it('per kategori dan cara bayar', () => {
    const r = catRows(list, cats, 'now');
    expect(r.map(x => [x.name, x.used])).toEqual([['Makan', 120000], ['Kopi', 80000]]);
    expect(r.map(catMeta)).toEqual(['lewat Rp20.000', 'belum dianggarkan']);
    expect(payRows(list)).toEqual([{ name: 'QRIS', amount: 120000, share: 0.6 }, { name: 'Tunai', amount: 80000, share: 0.4 }]);
  });
});
