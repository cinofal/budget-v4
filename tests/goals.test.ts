import { describe, it, expect } from 'vitest';
import { cutCands, dur, efUsage, fundOf, goalSaved, monthsTo, needMonthly, scenario, targetAt } from '../src/domain/goals';
import type { Category, Goal } from '../src/db/schema';

const C = (name: string, group: Category['group'], v: number, accountId?: string): Category => ({ id: name, name, group, planNow: v, planLater: v, order: 0, ...(accountId ? { accountId } : {}) });
const motor = { price: 25_000_000, downPaymentPct: 20, inflationPct: 0, returnPct: 0 };

describe('target', () => {
  it('target, setoran perlu, lama tercapai (tanpa inflasi/hasil = hitungan lurus)', () => {
    expect(targetAt(motor, 18)).toBe(5_000_000);
    expect(needMonthly(motor, 0, 10)).toBe(500_000);
    expect(monthsTo(motor, 500_000, 0)).toBe(10);
    expect(monthsTo(motor, 0, 0)).toBeNull();
    expect(monthsTo(motor, 0, 5_000_000)).toBe(0);
    expect(targetAt({ ...motor, downPaymentPct: 0 }, 0)).toBe(25_000_000); // 0 = tunai penuh, sama dengan v3
  });
  it('inflasi menaikkan target, hasil tabungan menurunkan setoran', () => {
    expect(targetAt({ ...motor, inflationPct: 3.5 }, 12)).toBeCloseTo(5_175_000, -3);
    expect(needMonthly({ ...motor, returnPct: 4 }, 0, 12)).toBeLessThan(needMonthly(motor, 0, 12));
  });
  it('dur', () => {
    expect([dur(null), dur(0), dur(5), dur(12), dur(18)]).toEqual(['lebih dari 50 tahun', 'sudah tercapai', '5 bulan', '1 th', '1 th 6 bln']);
  });
  it('skenario potong pos: cicilan tidak dipotong, makan maks 20%, "need" berhenti saat cukup', () => {
    const cats = [C('Makan', 'Kebutuhan', 1_000_000), C('Listrik', 'Kebutuhan', 200_000), C('Hiburan', 'Keinginan', 800_000), C('Cicilan', 'Keinginan', 500_000), C('Target: HP', 'Tabungan', 100_000)];
    const cc = cutCands(cats, 'now');
    expect(cc.map(c => c.name)).toEqual(['Makan', 'Hiburan']);
    expect(scenario('fast', 0, cc, 0)).toEqual({ Makan: 10, Hiburan: 100 });
    const cuts = scenario('need', 300_000, cc, 100_000);
    expect(cuts).toEqual({ Hiburan: 25 });
    expect(fundOf(cuts, 300_000, cc, 100_000)).toEqual({ buf: 100_000, bu: 100_000, ct: 200_000, monthly: 300_000 });
    expect(fundOf({}, 0, cc, 100_000).monthly).toBe(100_000);
  });
  it('terkumpul & dana darurat terpakai', () => {
    const g = { savedStart: 1_000 } as Goal;
    const tx = [
      { id: '1', type: 'out', amount: 200, categoryName: 'Target: HP', payMethod: '', note: '', date: '2026-12-02', ts: 1 },
      { id: '2', type: 'out', amount: 300, categoryName: 'Makan', payMethod: '', note: '', date: '2026-12-03', accountId: 'bsi', ts: 2 },
      { id: '3', type: 'out', amount: 100, categoryName: 'Dana darurat', payMethod: '', note: 'Isi ulang dana darurat', date: '2026-12-04', accountId: 'bri', ts: 3 },
    ] as const;
    const mv = [{ id: 'm', fromAccountId: 'bri', toAccountId: 'x', amount: 50, date: '2026-12-01', items: [{ name: 'Target: HP', amount: 50 }], ts: 1 }];
    expect(goalSaved(g, 'Target: HP', [...tx], mv)).toBe(1_250);
    const u = efUsage({ id: 'bsi', name: 'BSI', role: 'darurat', adminFee: 0 }, [C('Dana darurat', 'Tabungan', 0, 'bsi')], [...tx], [], ['2026-12-01', '2026-12-31']);
    expect(u).toEqual({ used: 300, refill: 100, owe: 200 });
  });
});

import 'fake-indexeddb/auto';
import { BudgetDB } from '../src/db/schema';
import { createGoal, deleteGoal, setGoalMonthly } from '../src/db/goals';

describe('target di DB', () => {
  it('buat (potong pos, nama unik, rekening investasi), ubah setoran, hapus kembalikan potongan, urungkan', async () => {
    const db = new BudgetDB('g-' + Math.random());
    await db.categories.bulkAdd([C('Hiburan', 'Keinginan', 800_000), C('Target: HP', 'Tabungan', 0)]);
    await db.accounts.add({ id: 'jago', name: 'Jago', role: 'investasi', adminFee: 0 });
    const g = { type: 'hp', name: 'HP', price: 8_000_000, downPaymentPct: 100, months: 12, inflationPct: 0, returnPct: 0, savedStart: 0 };
    await expect(createGoal(db, { ...g, price: 0 }, {}, 1, 'now')).rejects.toThrow('Isi nama dan harganya.');
    await expect(createGoal(db, g, {}, 0, 'now')).rejects.toThrow(/Pilih dari mana/);
    const { id, posName } = await createGoal(db, g, { Hiburan: 25 }, 300_000, 'now');
    expect(posName).toBe('Target: HP 2');
    expect((await db.categories.get('Hiburan'))!.planNow).toBe(600_000);
    const pos = (await db.categories.filter(c => c.goalId === id).first())!;
    expect(pos).toMatchObject({ planNow: 300_000, planLater: 0, accountId: 'jago', group: 'Tabungan' });
    expect((await db.goals.get(id))!.cuts).toEqual({ Hiburan: 200_000 });
    await setGoalMonthly(db, id, 'now', 450_000);
    expect((await db.categories.get(pos.id))!.planNow).toBe(450_000);
    const undo = (await deleteGoal(db, id))!;
    expect((await db.categories.get('Hiburan'))!.planNow).toBe(800_000);
    expect(await db.goals.count()).toBe(0);
    await undo();
    expect((await db.categories.get('Hiburan'))!.planNow).toBe(600_000);
    expect(await db.goals.count()).toBe(1);
  });
});
