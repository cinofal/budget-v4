import { describe, it, expect } from 'vitest';
import { monthTx, plan, safeDaily, spentByGroup, totals, txPeriod, warnings, shiftMonth } from '../src/domain/budget';
import type { Category, Transaction } from '../src/db/schema';

const cat = (name: string, group: Category['group'], planNow: number): Category => ({ id: name, name, group, planNow, planLater: 0, order: 0 });
const cats = [cat('Makan', 'Kebutuhan', 1000000), cat('Listrik', 'Kebutuhan', 230000), cat('Hiburan', 'Keinginan', 500000), cat('Dana darurat', 'Tabungan', 800000)];
let n = 0;
const tx = (type: 'in' | 'out', amount: number, categoryName: string, date: string): Transaction => ({ id: 't' + n++, type, amount, categoryName, payMethod: 'QRIS', note: '', date, ts: n });

describe('budget', () => {
  const list = [tx('out', 250000, 'Listrik', '2026-12-04'), tx('out', 60000, 'Makan', '2026-12-15'), tx('out', 40000, 'Parkir', '2026-12-16'), tx('in', 7500000, 'Gaji', '2026-12-01')];
  it('plan, totals, per kelompok', () => {
    expect(plan([{ id: 'i', name: 'Gaji', planNow: 7500000, planLater: 0, isDeduction: false, order: 0 }, { id: 'p', name: 'Pot', planNow: 100000, planLater: 0, isDeduction: true, order: 1 }], cats, 'now'))
      .toMatchObject({ income: 7400000, alloc: 2530000, buffer: 4870000, g: { Kebutuhan: 1230000, Keinginan: 500000, Tabungan: 800000 } });
    expect(totals(list)).toEqual({ i: 7500000, o: 350000 });
    // kategori tanpa pos dihitung Keinginan (sama seperti v3)
    expect(spentByGroup(list, cats)).toEqual({ Kebutuhan: 310000, Keinginan: 40000, Tabungan: 0 });
  });
  it('peringatan: lewat anggaran dan tanpa anggaran', () => {
    const w = warnings(list, cats, 'now', 90);
    expect(w.map(x => x.title)).toEqual(['Listrik lewat anggaran Rp20.000', 'Pengeluaran tanpa anggaran: Parkir']);
  });
  it('aman per hari', () => {
    const r = safeDaily(list, cats, 'now', '2026-12', 1, '2026-12-22');
    expect(r.daysLeft).toBe(10);
    expect(r.perDay).toBe((1730000 - 350000) / 10);
  });
  it('gaji cair 2 hari lebih awal ikut periode berikutnya', () => {
    expect(txPeriod({ type: 'in', categoryName: 'Gaji', date: '2026-12-23' }, 25)).toBe('2027-01');
    expect(txPeriod({ type: 'out', categoryName: 'Makan', date: '2026-12-23' }, 25)).toBe('2026-12');
    expect(monthTx(list, '2026-12', 1)).toHaveLength(4);
  });
  it('geser bulan', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});
