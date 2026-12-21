// Hitungan anggaran, dipindah dari v3 (plan, txPeriod, monthTx, totals, spentByGroup, warnings, "aman per hari").
import type { Category, Group, IncomeLine, Transaction } from '../db/schema';
import { parseD, periodOf, periodRange, today, ymd } from './period';
import { rp } from './money';

export type PlanKey = 'now' | 'later';
export const GROUPS: Group[] = ['Kebutuhan', 'Keinginan', 'Tabungan'];
export const ADM = 'Biaya admin bank';
export const INCOME_CATS = ['Gaji', 'Pemasukan lain', 'Saldo awal'];

const pv = (r: { planNow: number; planLater: number }, p: PlanKey) => (p === 'later' ? r.planLater : r.planNow) || 0;
export const planValue = pv;

export function plan(inc: IncomeLine[], cats: Category[], p: PlanKey) {
  const income = inc.reduce((s, r) => s + (r.isDeduction ? -1 : 1) * pv(r, p), 0);
  const alloc = cats.reduce((s, r) => s + pv(r, p), 0);
  const g = { Kebutuhan: 0, Keinginan: 0, Tabungan: 0 } as Record<Group, number>;
  cats.forEach(r => (g[r.group] += pv(r, p)));
  return { income, alloc, buffer: income - alloc, g };
}

/** Gaji yang cair 1–3 hari lebih awal (gajian jatuh di akhir pekan) ikut periode berikutnya. */
export function txPeriod(t: Pick<Transaction, 'type' | 'categoryName' | 'date'>, payday: number) {
  if (payday > 1 && t.type === 'in' && t.categoryName === 'Gaji') {
    const x = parseD(t.date); x.setDate(x.getDate() + 3);
    return periodOf(ymd(x), payday);
  }
  return periodOf(t.date, payday);
}

export const monthTx = (all: Transaction[], month: string, payday: number) =>
  all.filter(t => t.date && txPeriod(t, payday) === month)
    .sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);

export function totals(list: Transaction[]) {
  let i = 0, o = 0;
  list.forEach(t => (t.type === 'in' ? (i += t.amount) : (o += t.amount)));
  return { i, o };
}

export const groupOf = (cats: Category[], name: string): Group =>
  cats.find(c => c.name === name)?.group ?? (name === ADM ? 'Kebutuhan' : 'Keinginan');

export function spentByGroup(list: Transaction[], cats: Category[]) {
  const g = { Kebutuhan: 0, Keinginan: 0, Tabungan: 0 } as Record<Group, number>;
  list.filter(t => t.type === 'out').forEach(t => (g[groupOf(cats, t.categoryName)] += t.amount));
  return g;
}

export interface Warning { level: 'r' | 'o'; title: string; sub: string; category?: string }

export function warnings(list: Transaction[], cats: Category[], p: PlanKey, warnPct: number): Warning[] {
  const W: Warning[] = [], thr = (warnPct >= 50 && warnPct <= 100 ? warnPct : 90) / 100;
  const P = plan([], cats, p), G = spentByGroup(list, cats);
  const by: Record<string, number> = {}, cn: Record<string, number> = {};
  list.filter(t => t.type === 'out').forEach(t => { by[t.categoryName] = (by[t.categoryName] || 0) + t.amount; cn[t.categoryName] = (cn[t.categoryName] || 0) + 1; });
  cats.forEach(r => {
    const b = pv(r, p), u = by[r.name] || 0;
    if (!b || r.group === 'Tabungan') return;
    if (u > b) W.push({ level: 'r', title: `${r.name} lewat anggaran ${rp(u - b)}`, sub: `terpakai ${rp(u)} dari ${rp(b)}`, category: r.name });
    else if (u >= b * thr && (cn[r.name] || 0) > 1) W.push({ level: 'o', title: `${r.name} hampir habis: ${Math.round((u / b) * 100)}%`, sub: `sisa ${rp(b - u)} dari ${rp(b)}`, category: r.name });
  });
  (['Kebutuhan', 'Keinginan'] as Group[]).forEach(k => {
    const b = P.g[k], u = G[k];
    if (!b) return;
    if (u > b) W.push({ level: 'r', title: `Kelompok ${k} lewat ${rp(u - b)}`, sub: `terpakai ${rp(u)} dari ${rp(b)}` });
    else if (u >= b * thr) W.push({ level: 'o', title: `Kelompok ${k} sudah ${Math.round((u / b) * 100)}%`, sub: `sisa ${rp(b - u)}` });
  });
  const nb = Object.keys(by).filter(c => c !== ADM && !cats.some(r => r.name === c));
  if (nb.length) W.push({ level: 'o', title: `Pengeluaran tanpa anggaran: ${nb.join(', ')}`, sub: `total ${rp(nb.reduce((s, c) => s + by[c], 0))}, tambahkan posnya di Anggaran` });
  return W;
}

/** "Aman dipakai Rp…/hari": sisa anggaran kebutuhan + keinginan dibagi hari tersisa di periode berjalan. */
export function safeDaily(list: Transaction[], cats: Category[], p: PlanKey, month: string, payday: number, now = today()) {
  const P = plan([], cats, p), G = spentByGroup(list, cats);
  const left = Math.round((parseD(periodRange(month, payday)[1]).getTime() - parseD(now).getTime()) / 864e5) + 1;
  const spend = P.g.Kebutuhan + P.g.Keinginan - (G.Kebutuhan + G.Keinginan);
  return { perDay: spend > 0 ? spend / left : 0, daysLeft: left, exhausted: spend <= 0 };
}

export const monthLabel = (m: string) => parseD(m + '-01').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
export const shiftMonth = (m: string, d: number) => { const x = parseD(m + '-01'); x.setMonth(x.getMonth() + d); return ymd(x).slice(0, 7); };

/** Patokan porsi dari pemasukan (sama dengan v3): kebutuhan maks 50%, keinginan maks 30%, tabungan + sisa min 20%. */
export const PATOK: Record<Group, number> = { Kebutuhan: 0.5, Keinginan: 0.3, Tabungan: 0.2 };

export function portions(list: Transaction[], cats: Category[]) {
  const T = totals(list), G = spentByGroup(list, cats);
  if (!T.i) return null;
  const left = Math.max(0, T.i - T.o);
  return GROUPS.map(k => {
    const share = (G[k] + (k === 'Tabungan' ? left : 0)) / T.i;
    return { group: k, share, ok: k === 'Tabungan' ? share >= PATOK[k] : share <= PATOK[k] };
  });
}

export interface CatRow { name: string; group: Group; budget: number; used: number }
/** Pemakaian per kategori (pos + kategori tanpa anggaran), terbesar dulu. */
export function catRows(list: Transaction[], cats: Category[], p: PlanKey): CatRow[] {
  const by: Record<string, number> = {};
  list.filter(t => t.type === 'out').forEach(t => (by[t.categoryName] = (by[t.categoryName] || 0) + t.amount));
  return [
    ...cats.map(c => ({ name: c.name, group: c.group, budget: pv(c, p), used: by[c.name] || 0 })),
    ...Object.keys(by).filter(n => !cats.some(c => c.name === n)).map(n => ({ name: n, group: groupOf(cats, n), budget: 0, used: by[n] })),
  ].filter(r => r.used || r.budget).sort((a, b) => b.used - a.used || b.budget - a.budget);
}

export function catMeta(r: CatRow) {
  if (!r.budget) return 'belum dianggarkan';
  if (r.used > r.budget) return `lewat ${rp(r.used - r.budget)}`;
  return `${Math.round((r.used / r.budget) * 100)}% dari ${rp(r.budget)}`;
}

/** Pengeluaran per cara bayar, terbesar dulu. */
export function payRows(list: Transaction[]) {
  const by: Record<string, number> = {};
  let total = 0;
  list.filter(t => t.type === 'out').forEach(t => { by[t.payMethod] = (by[t.payMethod] || 0) + t.amount; total += t.amount; });
  return Object.entries(by).map(([name, amount]) => ({ name, amount, share: total ? amount / total : 0 })).sort((a, b) => b.amount - a.amount);
}
