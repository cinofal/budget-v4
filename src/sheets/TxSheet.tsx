import { useState } from 'preact/hooks';
import { db } from '../db';
import type { Transaction } from '../db/schema';
import { addTransaction, deleteTransaction } from '../db/tx';
import { INCOME_CATS } from '../domain/budget';
import { parseAmt, rp } from '../domain/money';
import { today } from '../domain/period';
import { Chips, Field, Segmented, Sheet } from '../ui/kit';
import { useLive } from '../ui/useLive';

export const PAYS = ['QRIS', 'Tunai', 'Transfer bank', 'GoPay', 'OVO', 'DANA', 'ShopeePay', 'Kartu debit', 'Kartu kredit', 'Paylater'];
export type Done = (text: string, undo?: () => unknown) => void;
type Draft = Partial<Transaction>;

/** Catat (tanpa id) atau Ubah (dengan id) transaksi. Ubah punya tombol Hapus + konfirmasi. */
export function TxSheet({ initial, onClose, onDone }: { initial: Draft; onClose: () => void; onDone: Done }) {
  const cats = useLive(() => db.categories.orderBy('order').toArray(), [], []);
  const [d, setD] = useState<Draft>({ type: 'out', payMethod: 'QRIS', note: '', date: today(), ...initial });
  const [amt, setAmt] = useState(initial.amount ? String(initial.amount) : '');
  const [err, setErr] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const editing = !!initial.id;
  const set = (p: Draft) => setD(x => ({ ...x, ...p }));
  const amount = parseAmt(amt);

  const catOpts = d.type === 'in' ? INCOME_CATS : [...(cats || []).map(c => c.name), 'Lainnya'];
  const withCur = (opts: string[], cur?: string) => (cur && !opts.includes(cur) ? [cur, ...opts] : opts);

  const save = async () => {
    if (!(amount > 0)) return setErr('Isi jumlahnya dulu, lebih dari 0.');
    const row = { type: d.type!, amount, categoryName: d.categoryName || catOpts[0], payMethod: d.payMethod!, note: (d.note || '').trim(), date: d.date || today(), ...(d.accountId ? { accountId: d.accountId } : {}) };
    if (editing) {
      const old = (await db.transactions.get(initial.id!))!;
      await db.transactions.put({ ...old, ...row });
      onDone('Perubahan disimpan.', () => db.transactions.put(old));
    } else {
      const { undo } = await addTransaction(db, row);
      onDone('Transaksi disimpan.', undo);
    }
  };
  const del = async () => {
    const r = await deleteTransaction(db, initial.id!);
    onDone('Transaksi dihapus.', r?.undo);
  };

  if (confirmDel) return (
    <Sheet title="Hapus transaksi?" onClose={() => setConfirmDel(false)}
      actions={<><button class="btn g" onClick={() => setConfirmDel(false)}>Batal</button><button class="btn r" onClick={del}>Hapus</button></>}>
      <p class="mut">“{initial.note || initial.categoryName}” {rp(initial.amount || 0)} akan dihapus. Kamu masih bisa membatalkannya sesaat lewat tombol Urungkan.</p>
    </Sheet>
  );

  return (
    <Sheet title={editing ? 'Ubah transaksi' : 'Catat transaksi'} onClose={onClose}
      actions={<><button class="btn g" onClick={onClose}>Batal</button><button class="btn" onClick={save}>Simpan</button></>}>
      <Segmented value={d.type as 'out' | 'in'} options={[['out', 'Keluar'], ['in', 'Masuk']]} onChange={type => set({ type, categoryName: undefined })} />
      <Field label="Jumlah" error={err}>
        <input inputMode="decimal" value={amt} placeholder="mis. 25rb atau 25000" aria-invalid={!!err} autoFocus={!editing && !amt}
          onInput={e => { setAmt(e.currentTarget.value); setErr(''); }} />
        {amount > 0 && <span class="mut">= {rp(amount)}</span>}
      </Field>
      <Field label="Kategori" group><Chips label="Kategori" value={d.categoryName || catOpts[0]} options={withCur(catOpts, d.categoryName)} onChange={categoryName => set({ categoryName })} /></Field>
      <Field label="Cara bayar" group><Chips label="Cara bayar" value={d.payMethod!} options={withCur(PAYS, d.payMethod)} onChange={payMethod => set({ payMethod })} /></Field>
      <Field label="Catatan (opsional)"><input value={d.note} onInput={e => set({ note: e.currentTarget.value })} placeholder="mis. Makan siang" /></Field>
      <Field label="Tanggal"><input type="date" value={d.date} max="2100-12-31" onInput={e => set({ date: e.currentTarget.value || today() })} /></Field>
      {editing && <button class="btn r" style="width:100%" onClick={() => setConfirmDel(true)}>Hapus transaksi</button>}
    </Sheet>
  );
}
