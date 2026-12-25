// Target tabungan & dana darurat, dipindah dari v3 (GTYPES, monthsTo, needMonthly, scenario, fundOf, goalSaved, efUsage).
import type { Account, Category, Goal, Transaction, Transfer } from '../db/schema';
import { planValue, type PlanKey } from './budget';
import { ADM } from './accounts';

export const GPFX = 'Target: ';
// [kunci, label, kenaikan harga %/th, DP %, hasil tabungan %/th, bulan default]
export const GTYPES: [string, string, number, number, number, number][] = [
  ['hp', 'HP', 0, 100, 0, 6], ['motor', 'Motor', 3.5, 20, 4, 18], ['mobil', 'Mobil', 3.5, 20, 4, 48], ['rumah', 'Rumah', 3.5, 20, 4, 60],
  ['sepeda', 'Sepeda', 0, 100, 0, 6], ['liburan', 'Liburan', 3.5, 100, 0, 12], ['lain', 'Lainnya', 0, 100, 0, 12],
];
export type GoalCalc = Pick<Goal, 'price' | 'downPaymentPct' | 'inflationPct' | 'returnPct'>;

const rm = (g: GoalCalc) => Math.pow(1 + (g.returnPct || 0) / 100, 1 / 12) - 1;
const gm = (g: GoalCalc) => Math.pow(1 + (g.inflationPct || 0) / 100, 1 / 12) - 1;
/** Uang yang perlu terkumpul bila tercapai m bulan lagi (DP atau harga penuh, naik ikut inflasi). */
export const targetAt = (g: GoalCalc, m: number) => (g.price * (g.downPaymentPct || 100)) / 100 * Math.pow(1 + gm(g), m);

/** Berapa bulan sampai tercapai dengan setoran bulanan. null = lebih dari 50 tahun. */
export function monthsTo(g: GoalCalc, monthly: number, saved: number) {
  let bal = saved;
  const r = rm(g);
  for (let m = 0; m <= 600; m++) { if (bal >= targetAt(g, m)) return m; bal = bal * (1 + r) + monthly; }
  return null;
}
/** Setoran per bulan supaya tercapai dalam n bulan, dibulatkan ke atas per seribu. */
export function needMonthly(g: GoalCalc, saved: number, n: number) {
  if (!n) return 0;
  const r = rm(g), need = Math.max(0, targetAt(g, n) - saved * Math.pow(1 + r, n));
  return Math.ceil((r ? (need * r) / (Math.pow(1 + r, n) - 1) : need / n) / 1000) * 1000;
}
export const monthAfter = (m: number, now = new Date()) => { const d = new Date(now); d.setMonth(d.getMonth() + m); return d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' }); };
export const dur = (m: number | null) => m == null ? 'lebih dari 50 tahun' : m <= 0 ? 'sudah tercapai' : m < 12 ? m + ' bulan' : Math.floor(m / 12) + ' th' + (m % 12 ? ' ' + (m % 12) + ' bln' : '');

/** Pos yang boleh dipotong untuk target: keinginan (kecuali cicilan) dan makan (maks 20%). */
export const cutCands = (cats: Category[], p: PlanKey) => cats.map(c => ({ name: c.name, group: c.group, v: planValue(c, p) }))
  .filter(x => x.v > 0 && !x.name.startsWith(GPFX) && ((x.group === 'Keinginan' && !/cicilan|kredit|paylater|utang|hutang/i.test(x.name)) || (x.group === 'Kebutuhan' && /makan/i.test(x.name))));
type Cand = ReturnType<typeof cutCands>[0];
export const cutAmt = (c: Cand, pct: number) => Math.round((c.v * pct) / 100 / 1000) * 1000;

export type Scenario = 'none' | 'ideal' | 'fast' | 'need';
/** Persen potong per pos untuk tiap skenario. "need" memotong bertahap sampai setoran yang perlu terpenuhi. */
export function scenario(name: Scenario, need: number, C: Cand[], buffer: number) {
  const cuts: Record<string, number> = {};
  if (name === 'ideal') C.forEach(c => { if (c.group === 'Keinginan') cuts[c.name] = 50; });
  if (name === 'fast') C.forEach(c => { cuts[c.name] = c.group === 'Keinginan' ? 100 : 10; });
  if (name === 'need') {
    let tot = Math.max(0, buffer);
    const steps: [Cand, number][] = [];
    [25, 50, 100].forEach(l => [...C].filter(c => c.group === 'Keinginan').sort((a, b) => b.v - a.v).forEach(c => steps.push([c, l])));
    [10, 20].forEach(l => C.filter(c => c.group === 'Kebutuhan').forEach(c => steps.push([c, l])));
    for (const [c, l] of steps) { if (tot >= need) break; tot += cutAmt(c, l) - cutAmt(c, cuts[c.name] || 0); cuts[c.name] = l; }
  }
  return cuts;
}
/** Setoran bulanan = sisa belum dialokasikan (seperlunya) + potongan pos. */
export function fundOf(cuts: Record<string, number>, need: number, C: Cand[], buffer: number) {
  const buf = Math.max(0, buffer), ct = C.reduce((s, c) => s + cutAmt(c, cuts[c.name] || 0), 0);
  const bu = need ? Math.min(buf, Math.max(0, need - ct)) : buf;
  return { buf, bu, ct, monthly: bu + ct };
}

/** Terkumpul = saldo awal + pengeluaran ke pos target + bagian transfer gajian untuk pos itu. */
export function goalSaved(g: Goal, posName: string, tx: Transaction[], mv: Transfer[]) {
  let s = g.savedStart || 0;
  for (const t of tx) if (t.type === 'out' && t.categoryName === posName) s += t.amount;
  for (const m of mv) for (const it of m.items) if (it.name === posName) s += it.amount;
  return s;
}

/** Dana darurat terpakai periode ini: pengeluaran/transfer keluar dari rekening darurat, dikurangi isi ulang. */
export function efUsage(a: Account, cats: Category[], tx: Transaction[], mv: Transfer[], [s, e]: [string, string]) {
  const target = (cat: string) => cats.find(c => c.name === cat && c.group === 'Tabungan')?.accountId;
  let used = 0, refill = 0;
  for (const t of tx) {
    if (t.date < s || t.date > e || t.type !== 'out') continue;
    if (t.accountId === a.id && t.categoryName !== ADM && target(t.categoryName) !== a.id) used += t.amount;
    else if (t.accountId !== a.id && target(t.categoryName) === a.id && /isi ulang/i.test(t.note)) refill += t.amount;
  }
  for (const m of mv) if (m.date >= s && m.date <= e && m.fromAccountId === a.id) used += m.amount;
  return { used, refill, owe: Math.max(0, used - refill) };
}
