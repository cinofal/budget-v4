import { describe, it, expect } from 'vitest';
import { adminDue, balance, roles, split } from '../src/domain/accounts';
import type { Account, Category, IncomeLine } from '../src/db/schema';

const A = (id: string, x: Partial<Account> = {}): Account => ({ id, name: id.toUpperCase(), role: '', adminFee: 0, ...x });
const C = (name: string, group: Category['group'], v: number, accountId?: string): Category => ({ id: name, name, group, planNow: v, planLater: v, order: 0, ...(accountId ? { accountId } : {}) });
const inc: IncomeLine[] = [{ id: 'i', name: 'Gaji', planNow: 7_500_000, planLater: 7_500_000, isDeduction: false, order: 0 }];

describe('rekening', () => {
  it('rekening gaji default = pertama; pos tanpa rekening ikut rekening gaji', () => {
    const R = roles([A('bri'), A('bsi')], {});
    expect(R.pay).toBe('bri');
    expect(R.of({ accountId: 'bsi' })).toBe('bsi');
    expect(R.of({ accountId: 'hilang' })).toBe('bri');
  });

  it('pembagian gaji per rekening, sisa ke rekening gaji', () => {
    const cats = [C('Makan', 'Kebutuhan', 2_000_000), C('Dana darurat', 'Tabungan', 1_000_000, 'bsi')];
    const S = split([A('bri'), A('bsi')], cats, inc, 'now', {});
    expect(S.rows.map(r => r.v)).toEqual([6_500_000, 1_000_000]);
    expect(S.buffer).toBe(4_500_000);
  });

  it('saldo: hanya gerakan sesudah disamakan; setoran tabungan masuk rekening tujuan; transfer', () => {
    const at = new Date(2026, 11, 10, 12).getTime();
    const bri = A('bri', { balanceBase: 1_000_000, balanceAt: at }), bsi = A('bsi', { balanceBase: 0, balanceAt: at });
    const cats = [C('Dana darurat', 'Tabungan', 0, 'bsi')];
    const tx = [
      { id: '1', type: 'out', amount: 50_000, categoryName: 'Makan', payMethod: 'QRIS', note: '', date: '2026-12-11', accountId: 'bri', ts: at + 1 },
      { id: '2', type: 'out', amount: 99, categoryName: 'Makan', payMethod: 'QRIS', note: '', date: '2026-12-09', accountId: 'bri', ts: at - 1 },
      { id: '3', type: 'out', amount: 200_000, categoryName: 'Dana darurat', payMethod: 'Transfer bank', note: '', date: '2026-12-11', accountId: 'bri', ts: at + 2 },
    ] as const;
    const mv = [{ id: 'm', fromAccountId: 'bri', toAccountId: 'bsi', amount: 300_000, date: '2026-12-12', items: [], ts: at + 3 }];
    const d = { tx: [...tx], inv: [], mv, cats };
    expect(balance(bri, d)).toBe(1_000_000 - 50_000 - 200_000 - 300_000);
    expect(balance(bsi, d)).toBe(200_000 + 300_000);
    expect(balance(A('x'), d)).toBeNull();
  });

  it('biaya admin: tiap bulan sejak mulai, tanggal dibatasi akhir bulan, tidak dobel', () => {
    const a = A('bri', { adminFee: 12_500, adminDay: 31, adminFrom: '2026-10-05' });
    const due = adminDue([a], ['bri-2026-11'], '2026-12-25');
    expect(due.map(x => [x.key, x.tx.date])).toEqual([['bri-2026-10', '2026-10-31']]); // Des 31 belum lewat, Nov sudah dicatat
    expect(adminDue([{ ...a, adminDay: 1 }], [], '2026-12-25').map(x => x.tx.date)).toEqual(['2026-11-01', '2026-12-01']); // Okt 1 sebelum mulai
  });
});

import 'fake-indexeddb/auto';
import { BudgetDB } from '../src/db/schema';
import { applyAdmin, deleteAccount, recordPayTransfers, setupAccounts, undoPayTransfers, updateAccount } from '../src/db/accounts';

describe('rekening di DB', () => {
  const mk = async () => {
    const db = new BudgetDB('a-' + Math.random());
    await db.categories.bulkAdd([C('Makan', 'Kebutuhan', 2_000_000), C('Dana darurat / tabungan', 'Tabungan', 1_000_000), C('Investasi', 'Tabungan', 300_000)].map((c, i) => ({ ...c, order: i })));
    return db;
  };

  it('atur rekening: gaji masuk ke pertama, pos tabungan dicocokkan, pos admin dibuat', async () => {
    const db = await mk();
    const acc = await setupAccounts(db, [{ name: 'BRI', role: '', balance: 2_350_000, fee: 12_500 }, { name: 'BSI', role: 'darurat' }, { name: 'Jago', role: 'investasi' }, { name: ' ', role: '' }]);
    expect(acc).toHaveLength(3);
    expect((await db.settings.get('payAccountId'))!.value).toBe(acc[0].id);
    expect((await db.categories.get('Dana darurat / tabungan'))!.accountId).toBe(acc[1].id);
    expect((await db.categories.get('Investasi'))!.accountId).toBe(acc[2].id);
    expect((await db.categories.filter(c => c.name === 'Biaya admin bank').first())!.planNow).toBe(12_500);
    expect(acc[0]).toMatchObject({ balanceBase: 2_350_000, adminFrom: expect.any(String) });
    await expect(setupAccounts(db, [{ name: '', role: '' }])).rejects.toThrow();
  });

  it('admin dicatat sekali; berhenti kalau dikosongkan', async () => {
    const db = await mk();
    const [a] = await setupAccounts(db, [{ name: 'BRI', role: '' }]);
    await updateAccount(db, a.id, { adminFee: 10_000, adminDay: 1 });
    await db.accounts.update(a.id, { adminFrom: '2026-11-01' });
    expect(await applyAdmin(db, '2026-12-25')).toBe(2);
    expect(await applyAdmin(db, '2026-12-25')).toBe(0);
    await updateAccount(db, a.id, { adminFee: 0 });
    expect((await db.accounts.get(a.id))!.adminFrom).toBeUndefined();
  });

  it('transfer gajian bisa dibatalkan; hapus rekening bisa diurungkan', async () => {
    const db = await mk();
    const [bri, bsi] = await setupAccounts(db, [{ name: 'BRI', role: '' }, { name: 'BSI', role: 'darurat' }]);
    await recordPayTransfers(db, 'gaji-2026-12', bri.id, [{ id: bri.id, v: 5, items: [] }, { id: bsi.id, v: 1_000_000, items: [] }]);
    expect(await db.transfers.count()).toBe(1);
    await undoPayTransfers(db, 'gaji-2026-12');
    expect(await db.transfers.count()).toBe(0);
    await db.transactions.add({ id: 't', type: 'out', amount: 1, categoryName: 'Makan', payMethod: 'QRIS', note: '', date: '2026-12-01', accountId: bsi.id, ts: 1 });
    const undo = await deleteAccount(db, bsi.id);
    expect((await db.transactions.get('t'))!.accountId).toBeUndefined();
    expect((await db.categories.get('Dana darurat / tabungan'))!.accountId).toBeUndefined();
    await undo();
    expect((await db.transactions.get('t'))!.accountId).toBe(bsi.id);
    expect((await db.categories.get('Dana darurat / tabungan'))!.accountId).toBe(bsi.id);
  });
});
