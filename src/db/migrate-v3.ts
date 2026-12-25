import type { BudgetDB, Account, Category, Goal, IncomeLine, InvestmentTx, Setting, Transaction, Transfer, Group } from './schema';
import { DATA_TABLES } from './schema';

// Data v3: satu JSON di localStorage 'budget-bulanan-v3', juga format file cadangan v3.
export const V3_KEYS = {
  data: 'budget-bulanan-v3',
  lastBackup: 'budget-bulanan-lastbackup',
  lastPay: 'budget-bulanan-lastpay',
  lastAccount: 'budget-bulanan-lastac',
  tutorial: 'budget-bulanan-tutorial',
  pin: 'budget-bulanan-pin',
} as const;

type Obj = Record<string, any>;
interface V4Data {
  settings: Setting[]; accounts: Account[]; incomeLines: IncomeLine[]; categories: Category[];
  transactions: Transaction[]; transfers: Transfer[]; goals: Goal[]; investmentTx: InvestmentTx[];
  prices: { code: string; price: number }[];
}

const int = (v: unknown) => Math.round(Number(v) || 0);
const dec = (v: unknown) => Number(String(v ?? '').replace(/\./g, '').replace(',', '.')) || 0;
const plan = (p: unknown) => (p === 'pg3' ? 'later' : 'now') as 'now' | 'later';
const GROUPS: Group[] = ['Kebutuhan', 'Keinginan', 'Tabungan'];
const entries = (o: unknown): [string, Obj][] => (o && typeof o === 'object' ? Object.entries(o as Obj) : []);

/** Pengaturan rekening v3: rekening gaji masuk, rekening sisa, dan biaya admin yang sudah dicatat (cegah dobel). */
const accountSettings = (b: Obj): Setting[] => [
  ...(b.payAc ? [{ key: 'payAccountId', value: String(b.payAc) }] : []),
  ...(b.sisaAc ? [{ key: 'restAccountId', value: String(b.sisaAc) }] : []),
  ...(Array.isArray(b.admDone) && b.admDone.length ? [{ key: 'adminDone', value: b.admDone.map(String) }] : []),
];

/** Ubah objek data v3 menjadi baris-baris tabel v4. Murni, tanpa efek samping. */
export function v3ToV4(o: Obj, extra: Partial<Record<keyof typeof V3_KEYS, string | null>> = {}): V4Data {
  if (!o || typeof o !== 'object' || typeof o.tx !== 'object') throw new Error('Bukan data Budget Bulanan v3');
  const b: Obj = o.budget || {};

  const settings: Setting[] = [
    { key: 'schemaVersion', value: 4 },
    { key: 'payday', value: int(b.payday) || 1 },
    { key: 'planActive', value: plan(b.phase) },
  ];
  if (b.warnPct != null) settings.push({ key: 'warnPct', value: Number(b.warnPct) });
  if (b.efMonths != null) settings.push({ key: 'efMonths', value: Number(b.efMonths) });
  settings.push(...accountSettings(b));
  const map: [keyof typeof V3_KEYS, string][] = [['lastBackup', 'lastBackupAt'], ['lastPay', 'lastPay'], ['lastAccount', 'lastAccount'], ['tutorial', 'tutorialDone'], ['pin', 'pinHash']];
  for (const [k, key] of map) if (extra[k]) settings.push({ key, value: extra[k] });

  return {
    settings,
    accounts: (b.acc || []).map((a: Obj): Account => ({
      id: String(a.id), name: String(a.n ?? ''), role: a.role || '', adminFee: int(a.adm),
      ...(a.admD ? { adminDay: int(a.admD) } : {}), ...(a.admFrom ? { adminFrom: a.admFrom } : {}),
      ...(a.base != null ? { balanceBase: int(a.base), balanceAt: int(a.bts) } : {}),
    })),
    incomeLines: (b.inc || []).map((r: Obj, i: number): IncomeLine => ({
      id: 'inc' + i, name: String(r.n ?? ''), planNow: int(r.pg2), planLater: int(r.pg3), isDeduction: !!r.minus, order: i,
    })),
    categories: (b.pos || []).map((r: Obj, i: number): Category => ({
      id: 'pos' + i, name: String(r.n ?? ''), group: GROUPS.includes(r.k) ? r.k : 'Kebutuhan',
      planNow: int(r.pg2), planLater: int(r.pg3), order: i,
      ...(r.s != null ? { suggestShare: Number(r.s) } : {}), ...(r.ac ? { accountId: r.ac } : {}), ...(r.goal ? { goalId: r.goal } : {}),
    })),
    transactions: entries(o.tx).map(([id, t]): Transaction => ({
      id, type: t.t === 'in' ? 'in' : 'out', amount: int(t.amt), categoryName: String(t.cat ?? ''),
      payMethod: String(t.pay ?? ''), note: String(t.note ?? ''), date: String(t.d), ts: int(t.ts),
      ...(t.ac ? { accountId: t.ac } : {}),
    })),
    transfers: entries(o.mv).map(([id, m]): Transfer => ({
      id, fromAccountId: String(m.from ?? ''), toAccountId: String(m.to ?? ''), amount: int(m.amt), date: String(m.d), ts: int(m.ts),
      items: (m.items || []).map((it: Obj) => ({ name: String(it.n ?? ''), amount: int(it.v) })),
      ...(m.tag ? { tag: m.tag } : {}),
    })),
    goals: (b.goals || []).map((g: Obj): Goal => ({
      id: String(g.id), type: String(g.type ?? 'lain'), name: String(g.n ?? ''), price: int(g.price), downPaymentPct: Number(g.dp) || 0,
      months: int(g.months), inflationPct: Number(g.infl) || 0, returnPct: Number(g.ret) || 0, savedStart: int(g.saved0),
      cuts: g.cuts || {}, ...(g.phase ? { plan: plan(g.phase) } : {}),
    })),
    investmentTx: entries(o.inv).map(([id, t]): InvestmentTx => ({
      id, kind: t.j, instrument: String(t.ins ?? 'Lainnya'), code: String(t.kode ?? '').toUpperCase(), platform: String(t.plat ?? ''),
      qty: dec(t.q), amount: int(t.v), date: String(t.d), ts: int(t.ts), ...(t.ac ? { accountId: t.ac } : {}),
    })),
    prices: entries(o.prices).map(([code, p]) => ({ code: code.toUpperCase(), price: Number(p) || 0 })),
  };
}

/** Ganti seluruh isi DB dengan data v3 (juga dipakai saat Pulihkan file v3). Atomik: gagal = tidak ada yang berubah. */
export async function importV3(db: BudgetDB, o: Obj, extra: Parameters<typeof v3ToV4>[1] = {}) {
  const data = v3ToV4(o, extra);
  await db.transaction('rw', DATA_TABLES.map(t => db.table(t)), async () => {
    for (const t of DATA_TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(data[t] as any[]);
    }
    // Verifikasi: jumlah baris dan total uang transaksi harus sama dengan sumbernya.
    const n = await db.transactions.count();
    let sum = 0;
    await db.transactions.each(t => { sum += t.type === 'in' ? t.amount : -t.amount; });
    const want = data.transactions.reduce((s, t) => s + (t.type === 'in' ? t.amount : -t.amount), 0);
    if (n !== data.transactions.length || sum !== want) throw new Error('Verifikasi migrasi gagal');
  });
  return { transactions: data.transactions.length, categories: data.categories.length };
}

/** Migrasi otomatis sekali: hanya jika DB kosong dan ada data v3. localStorage v3 TIDAK dihapus (cadangan). */
export async function migrateFromLocalStorage(db: BudgetDB, ls: Pick<Storage, 'getItem'> = localStorage) {
  if (await db.settings.get('schemaVersion')) return null;
  const raw = ls.getItem(V3_KEYS.data);
  if (!raw) return null;
  const extra = Object.fromEntries(Object.entries(V3_KEYS).filter(([k]) => k !== 'data').map(([k, key]) => [k, ls.getItem(key)]));
  const res = await importV3(db, JSON.parse(raw), extra);
  await db.settings.put({ key: 'migratedFromV3At', value: Date.now() });
  return res;
}

/**
 * Perbaikan sekali jalan (Fase 4b): migrasi awal belum membawa saldo rekening (base/bts), rekening gaji/sisa,
 * dan daftar biaya admin yang sudah dicatat. Ambil dari localStorage v3 yang masih disimpan; tidak menimpa isian v4.
 */
export async function patchV3Accounts(db: BudgetDB, ls: Pick<Storage, 'getItem'> = localStorage) {
  if (!(await db.settings.get('migratedFromV3At')) || (await db.settings.get('v3AccountsPatched'))) return 0;
  let b: Obj = {};
  try { b = JSON.parse(ls.getItem(V3_KEYS.data) || '{}').budget || {}; } catch { /* data v3 rusak: tidak ada yang bisa diambil */ }
  let n = 0;
  await db.transaction('rw', db.accounts, db.settings, async () => {
    for (const a of (b.acc || []) as Obj[]) {
      const cur = await db.accounts.get(String(a.id));
      if (cur && cur.balanceBase == null && a.base != null) { await db.accounts.update(cur.id, { balanceBase: int(a.base), balanceAt: int(a.bts) }); n++; }
    }
    for (const s of accountSettings(b)) if (!(await db.settings.get(s.key))) { await db.settings.put(s); n++; }
    await db.settings.put({ key: 'v3AccountsPatched', value: Date.now() });
  });
  return n;
}
