// Rekening, dipindah dari v3: accBal, accRoles, accSplit, applyAdmin.
import type { Account, Category, InvestmentTx, Transaction, Transfer } from '../db/schema';
import { planValue, plan, type PlanKey } from './budget';
import type { IncomeLine } from '../db/schema';
import { parseD, ymd } from './period';

export const ADM = 'Biaya admin bank';
export const SA = 'Saldo awal';

/** Rekening gaji masuk (default: rekening pertama) dan rekening tiap pos. */
export function roles(acc: Account[], cfg: { payAccountId?: unknown; restAccountId?: unknown }) {
  const ids = acc.map(a => a.id);
  const pay = ids.includes(cfg.payAccountId as string) ? (cfg.payAccountId as string) : ids[0];
  const rest = ids.includes(cfg.restAccountId as string) ? (cfg.restAccountId as string) : pay;
  return { pay, rest, of: (c: Pick<Category, 'accountId'>) => (c.accountId && ids.includes(c.accountId) ? c.accountId : pay) };
}

/** Saldo = saldo yang disamakan + semua gerakan sesudahnya. null = belum pernah disamakan. */
export function balance(a: Account, d: { tx: Transaction[]; inv: InvestmentTx[]; mv: Transfer[]; cats: Category[] }) {
  if (a.balanceBase == null) return null;
  const t0 = a.balanceAt || 0, d0 = t0 ? ymd(new Date(t0)) : '';
  const after = (x: { ts: number; date: string }) => x.ts > t0 && x.date >= d0;
  let v = a.balanceBase;
  for (const t of d.tx) {
    if (t.categoryName === SA || !after(t)) continue;
    if (t.accountId === a.id) v += t.type === 'in' ? t.amount : -t.amount;
    // setoran tabungan dari rekening lain masuk ke rekening tujuan posnya
    else if (t.type === 'out' && d.cats.find(c => c.name === t.categoryName && c.group === 'Tabungan')?.accountId === a.id) v += t.amount;
  }
  for (const t of d.inv) if (t.accountId === a.id && after(t)) v += t.kind === 'Beli' ? -t.amount : t.amount;
  for (const m of d.mv) if (m.ts > t0) { if (m.toAccountId === a.id) v += m.amount; if (m.fromAccountId === a.id) v -= m.amount; }
  return v;
}

/** Pembagian gaji ke rekening menurut pos. Sisa belum dialokasikan masuk rekening "sisa". */
export function split(acc: Account[], cats: Category[], inc: IncomeLine[], p: PlanKey, cfg: Parameters<typeof roles>[1]) {
  const R = roles(acc, cfg), P = plan(inc, cats, p);
  const rows = acc.map(a => ({ ...a, v: 0, items: [] as { name: string; amount: number }[] }));
  const by = Object.fromEntries(rows.map(r => [r.id, r]));
  for (const c of cats) { const v = planValue(c, p), r = by[R.of(c)]; if (r && v) { r.v += v; r.items.push({ name: c.name, amount: v }); } }
  if (P.buffer > 0 && by[R.rest]) { by[R.rest].v += P.buffer; by[R.rest].items.push({ name: 'sisa belum dialokasikan', amount: P.buffer }); }
  return { rows, pay: R.pay, income: P.income, buffer: P.buffer };
}

/** Biaya admin yang sudah jatuh tempo tapi belum dicatat. Kunci "id-YYYY-MM" mencegah dobel (dihapus = tidak dibuat ulang). */
export function adminDue(acc: Account[], done: string[], now: string) {
  const out: { key: string; tx: Omit<Transaction, 'id' | 'ts'> }[] = [], seen = new Set(done), end = parseD(now);
  for (const a of acc) {
    if (!(a.adminFee > 0) || !a.adminFrom) continue;
    const f = parseD(a.adminFrom);
    for (let y = f.getFullYear(), m = f.getMonth(); y < end.getFullYear() || (y === end.getFullYear() && m <= end.getMonth()); m === 11 ? (y++, m = 0) : m++) {
      const dim = new Date(y, m + 1, 0).getDate(), d = ymd(new Date(y, m, Math.min(a.adminDay || dim, dim)));
      const key = `${a.id}-${y}-${String(m + 1).padStart(2, '0')}`;
      if (d < a.adminFrom || d > now || seen.has(key)) continue;
      out.push({ key, tx: { type: 'out', amount: a.adminFee, categoryName: ADM, payMethod: 'Potong otomatis', note: 'Biaya admin ' + a.name, date: d, accountId: a.id } });
    }
  }
  return out;
}
