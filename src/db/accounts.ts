import type { Account, BudgetDB, Transfer } from './schema';
import { ADM, adminDue } from '../domain/accounts';
import { today, uid } from '../domain/period';

const ROLE_RE = { darurat: /darurat|tabung/i, investasi: /invest|saham|reksa|emas/i };

/** Pos "Biaya admin bank" dianggarkan minimal sebesar total biaya admin semua rekening (sama dengan v3). */
async function ensureAdminPos(db: BudgetDB) {
  const tot = (await db.accounts.toArray()).reduce((s, a) => s + (a.adminFee || 0), 0);
  if (!tot) return;
  const c = await db.categories.filter(x => x.name === ADM).first();
  if (c) return db.categories.update(c.id, { planNow: Math.max(c.planNow, tot), planLater: Math.max(c.planLater, tot) });
  const order = ((await db.categories.orderBy('order').last())?.order ?? -1) + 1;
  await db.categories.add({ id: uid(), name: ADM, group: 'Kebutuhan', planNow: tot, planLater: tot, order });
}

export interface SetupRow { name: string; role: Account['role']; balance?: number; fee?: number }

/** Atur rekening (S13): rekening pertama = gaji masuk; pos tabungan dicocokkan ke rekening dana darurat/investasi. */
export async function setupAccounts(db: BudgetDB, rows: SetupRow[]) {
  const now = Date.now(), td = today(), base = uid(); // id = base + urutan, supaya urutan rekening tetap seperti diisi
  const acc: Account[] = rows.filter(r => r.name.trim()).map((r, i) => ({
    id: base + String(i).padStart(2, '0'), name: r.name.trim(), role: r.role, adminFee: r.fee || 0,
    ...(r.fee ? { adminFrom: td } : {}), ...(r.balance != null ? { balanceBase: r.balance, balanceAt: now } : {}),
  }));
  if (!acc.length) throw new Error('Isi minimal satu nama rekening.');
  await db.transaction('rw', db.accounts, db.categories, db.settings, async () => {
    await db.accounts.bulkAdd(acc);
    if (!(await db.settings.get('payAccountId'))) await db.settings.put({ key: 'payAccountId', value: acc[0].id });
    for (const a of acc) if (a.role) await db.categories.filter(c => c.group === 'Tabungan' && !c.accountId && ROLE_RE[a.role as 'darurat'].test(c.name)).modify({ accountId: a.id });
    await ensureAdminPos(db);
  });
  return acc;
}

/** Ubah rekening. Biaya admin baru mulai dihitung hari ini; 0 = berhenti. */
export async function updateAccount(db: BudgetDB, id: string, p: Partial<Account>) {
  const old = await db.accounts.get(id);
  if (!old) return;
  const fee = p.adminFee ?? old.adminFee;
  const next: Account = { ...old, ...p, adminFee: fee };
  if (fee > 0) next.adminFrom = old.adminFee > 0 && old.adminFrom ? old.adminFrom : today();
  else { delete next.adminFrom; delete next.adminDay; }
  await db.accounts.put(next);
  await ensureAdminPos(db);
}

/** Pos dibayar dari rekening ini (on) atau kembali ke rekening gaji (off). */
export const setPosAccount = (db: BudgetDB, catId: string, accountId?: string) =>
  db.categories.where('id').equals(catId).modify(c => { if (accountId) c.accountId = accountId; else delete c.accountId; });

/** Hapus rekening: pos & transaksi lepas dari rekening ini, datanya tetap. Kembalikan fungsi urungkan. */
export async function deleteAccount(db: BudgetDB, id: string) {
  const tables = [db.accounts, db.categories, db.transactions, db.investmentTx, db.settings];
  return db.transaction('rw', tables, async () => {
    const acc = (await db.accounts.get(id))!;
    const cats = (await db.categories.filter(c => c.accountId === id).toArray()).map(c => c.id);
    const txs = await db.transactions.where('accountId').equals(id).primaryKeys();
    const invs = await db.investmentTx.where('accountId').equals(id).primaryKeys();
    const pay = (await db.settings.get('payAccountId'))?.value;
    const off = (o: { accountId?: string }) => { delete o.accountId; };
    await db.accounts.delete(id);
    await db.categories.where('id').anyOf(cats).modify(off);
    await db.transactions.where('id').anyOf(txs).modify(off);
    await db.investmentTx.where('id').anyOf(invs).modify(off);
    if (pay === id) await db.settings.delete('payAccountId');
    return () => db.transaction('rw', tables, async () => {
      await db.accounts.add(acc);
      const on = (o: { accountId?: string }) => { o.accountId = id; };
      await db.categories.where('id').anyOf(cats).modify(on);
      await db.transactions.where('id').anyOf(txs).modify(on);
      await db.investmentTx.where('id').anyOf(invs).modify(on);
      if (pay === id) await db.settings.put({ key: 'payAccountId', value: id });
    });
  });
}

/** Catat transfer gajian periode ini (tag "gaji-YYYY-MM") supaya saldo tiap rekening ikut berpindah. */
export async function recordPayTransfers(db: BudgetDB, tag: string, from: string, rows: { id: string; v: number; items: Transfer['items'] }[]) {
  const ts = Date.now(), d = today();
  await db.transfers.bulkAdd(rows.filter(r => r.v > 0 && r.id !== from).map((r, k) => ({ id: uid() + k, fromAccountId: from, toAccountId: r.id, amount: r.v, date: d, tag, items: r.items, ts: ts + k })));
}
export const undoPayTransfers = (db: BudgetDB, tag: string) => db.transfers.where('tag').equals(tag).delete();

/** Catat biaya admin yang sudah lewat tanggalnya. Dipanggil saat aplikasi dibuka. */
export async function applyAdmin(db: BudgetDB, now = today()) {
  return db.transaction('rw', db.accounts, db.transactions, db.settings, async () => {
    const done = ((await db.settings.get('adminDone'))?.value as string[]) || [];
    const due = adminDue(await db.accounts.toArray(), done, now);
    if (!due.length) return 0;
    const ts = Date.now();
    await db.transactions.bulkAdd(due.map((x, i) => ({ ...x.tx, id: uid() + i, ts: ts + i })));
    await db.settings.put({ key: 'adminDone', value: [...done, ...due.map(x => x.key)] });
    return due.length;
  });
}
