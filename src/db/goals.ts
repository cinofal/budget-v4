import type { BudgetDB, Category, Goal } from './schema';
import { planValue, type PlanKey } from '../domain/budget';
import { cutAmt, cutCands, GPFX } from '../domain/goals';
import { uid } from '../domain/period';

const field = (p: PlanKey) => (p === 'later' ? 'planLater' : 'planNow');

/**
 * Buat target: pos "Target: <nama>" (Tabungan) dengan setoran bulanan, potong pos sesuai persen.
 * Potongan disimpan di goal.cuts (rupiah) supaya bisa dikembalikan saat target dihapus.
 */
export async function createGoal(db: BudgetDB, g: Omit<Goal, 'id' | 'cuts' | 'plan'>, cutPct: Record<string, number>, monthly: number, p: PlanKey) {
  if (!g.name.trim() || !(g.price > 0)) throw new Error('Isi nama dan harganya.');
  if (!(monthly > 0)) throw new Error('Pilih dari mana dananya (Ideal, Ngebut, atau Sesuai target).');
  return db.transaction('rw', db.categories, db.goals, db.accounts, async () => {
    const cats = await db.categories.toArray(), cuts: Record<string, number> = {};
    for (const c of cutCands(cats, p)) {
      const a = cutAmt(c, cutPct[c.name] || 0);
      if (!a) continue;
      const row = cats.find(x => x.name === c.name)!;
      await db.categories.update(row.id, { [field(p)]: Math.max(0, planValue(row, p) - a) });
      cuts[c.name] = a;
    }
    let pn = GPFX + g.name.trim(), k = 2;
    while (cats.some(c => c.name === pn)) pn = GPFX + g.name.trim() + ' ' + k++;
    const id = uid(), inv = (await db.accounts.toArray()).find(a => a.role === 'investasi');
    await db.goals.add({ ...g, id, name: pn.slice(GPFX.length), cuts, plan: p });
    const order = ((await db.categories.orderBy('order').last())?.order ?? -1) + 1;
    const cat: Category = { id: uid() + 'g', name: pn, group: 'Tabungan', planNow: p === 'now' ? monthly : 0, planLater: p === 'later' ? monthly : 0, goalId: id, order, ...(inv ? { accountId: inv.id } : {}) };
    await db.categories.add(cat);
    return { id, posName: pn };
  });
}

/** Ubah setoran per bulan (pos target pada rencana p). */
export async function setGoalMonthly(db: BudgetDB, goalId: string, p: PlanKey, v: number) {
  const c = await db.categories.filter(x => x.goalId === goalId).first();
  if (c) await db.categories.update(c.id, { [field(p)]: Math.max(0, Math.round(v)) });
}

/** Hapus target + posnya, kembalikan potongan. Transaksi lama tetap. Kembalikan fungsi urungkan. */
export async function deleteGoal(db: BudgetDB, goalId: string) {
  return db.transaction('rw', db.categories, db.goals, async () => {
    const g = await db.goals.get(goalId);
    if (!g) return undefined;
    const before = await db.categories.toArray();
    const p = g.plan || 'now';
    for (const [n, a] of Object.entries(g.cuts || {})) {
      const c = before.find(x => x.name === n);
      if (c) await db.categories.update(c.id, { [field(p)]: planValue(c, p) + a });
    }
    await db.categories.bulkDelete(before.filter(c => c.goalId === goalId).map(c => c.id));
    await db.goals.delete(goalId);
    return () => db.transaction('rw', db.categories, db.goals, async () => { await db.categories.bulkPut(before); await db.goals.put(g); });
  });
}
