import { db } from '../db';
import { balance } from '../domain/accounts';
import type { PlanKey } from '../domain/budget';
import { normPayday } from '../domain/period';
import { useLive } from './useLive';

/** Pengaturan yang sering dipakai layar, dengan nilai default. */
export function useSettings() {
  const s = useLive(async () => Object.fromEntries((await db.settings.toArray()).map(x => [x.key, x.value])), [], {} as Record<string, unknown>) || {};
  return { raw: s, payday: normPayday(s.payday), plan: ((s.planActive as PlanKey) || 'now') as PlanKey, warnPct: Number(s.warnPct) || 90 };
}
export const useCats = () => useLive(() => db.categories.orderBy('order').toArray(), [], []) || [];
export const useIncome = () => useLive(() => db.incomeLines.orderBy('order').toArray(), [], []) || [];
export const useAllTx = () => useLive(() => db.transactions.toArray(), [], []) || [];

/** Rekening beserta saldonya (null = belum disamakan dengan aplikasi bank). */
export function useAccounts() {
  return useLive(async () => {
    const [acc, tx, inv, mv, cats] = await Promise.all([db.accounts.toArray(), db.transactions.toArray(), db.investmentTx.toArray(), db.transfers.toArray(), db.categories.toArray()]);
    return acc.map(a => ({ ...a, bal: balance(a, { tx, inv, mv, cats }) }));
  }, [], []) || [];
}
