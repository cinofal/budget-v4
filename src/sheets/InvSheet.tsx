import { useState } from 'preact/hooks';
import { db } from '../db';
import type { InvestmentTx } from '../db/schema';
import { dec, INSTRUMENTS, KINDS, ownedQty, qtyUnit } from '../domain/invest';
import { parseAmt, rp } from '../domain/money';
import { today, uid } from '../domain/period';
import { AccountChips, Chips, Field, Sheet } from '../ui/kit';
import { useLive } from '../ui/useLive';
import type { Done } from './TxSheet';

type Draft = Partial<InvestmentTx>;
const fmtQty = (q?: number) => (q ? q.toLocaleString('id-ID', { maximumFractionDigits: 4 }) : '');

/** Catat (tanpa id) atau Ubah (dengan id) transaksi investasi. Desain: Figma S10–S12. */
export function InvSheet({ initial, onClose, onDone }: { initial: Draft; onClose: () => void; onDone: Done }) {
  const editing = !!initial.id;
  const [d, setD] = useState<Draft>({ kind: 'Beli', instrument: 'Saham', code: '', platform: '', date: today(), ...initial });
  const [qty, setQty] = useState(fmtQty(initial.qty));
  const [amt, setAmt] = useState(initial.amount ? initial.amount.toLocaleString('id-ID') : '');
  const [err, setErr] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const set = (p: Draft) => { setD(x => ({ ...x, ...p })); setErr(''); };
  const accs = useLive(() => db.accounts.toArray(), [], []) || [];
  const needQty = d.kind === 'Beli' || d.kind === 'Jual';
  const unit = qtyUnit(d.instrument!);

  const save = async () => {
    const code = (d.code || '').trim().toUpperCase(), q = needQty ? dec(qty) : 0, amount = parseAmt(amt);
    if (!code || !(amount > 0) || !d.date || (needQty && !(q > 0))) return setErr('Lengkapi kode, jumlah, nilai, dan tanggal.');
    if (d.kind === 'Jual') {
      const owned = ownedQty(await db.investmentTx.toArray(), code, initial.id);
      if (q > owned + 1e-9) return setErr(`Jumlah jual lebih dari yang dimiliki (${fmtQty(owned) || 0} ${unit} ${code}).`);
    }
    const row: InvestmentTx = { ...(initial as InvestmentTx), id: initial.id || uid(), ts: initial.ts || Date.now(),
      kind: d.kind!, instrument: d.instrument!, code, platform: (d.platform || '').trim(), qty: q, amount, date: d.date };
    if (d.accountId) row.accountId = d.accountId; else delete row.accountId;
    const old = editing ? await db.investmentTx.get(row.id) : undefined;
    await db.investmentTx.put(row);
    onDone(editing ? 'Perubahan disimpan.' : 'Transaksi investasi disimpan.', () => (old ? db.investmentTx.put(old) : db.investmentTx.delete(row.id)));
  };
  const del = async () => {
    const old = (await db.investmentTx.get(initial.id!))!;
    await db.investmentTx.delete(old.id);
    onDone('Transaksi investasi dihapus.', () => db.investmentTx.add(old));
  };

  if (confirmDel) return (
    <Sheet title="Hapus transaksi investasi?" onClose={() => setConfirmDel(false)}
      actions={<><button class="btn g" onClick={() => setConfirmDel(false)}>Batal</button><button class="btn r" onClick={del}>Hapus</button></>}>
      <p class="mut">“{initial.kind} {initial.code}” {rp(initial.amount || 0)} akan dihapus dan portofolio dihitung ulang. Kamu masih bisa membatalkannya sesaat lewat tombol Urungkan.</p>
    </Sheet>
  );

  return (
    <Sheet title={editing ? 'Ubah transaksi investasi' : 'Catat transaksi investasi'} onClose={onClose}
      actions={<>{editing && <button class="btn r" onClick={() => setConfirmDel(true)}>Hapus</button>}
        <button class="btn g" onClick={onClose}>Batal</button><button class="btn" onClick={save}>Simpan</button></>}>
      <Field label="Jenis" group><Chips label="Jenis" value={d.kind!} options={[...KINDS]} onChange={k => set({ kind: k as InvestmentTx['kind'] })} /></Field>
      <Field label="Instrumen" group><Chips label="Instrumen" value={d.instrument!} options={INSTRUMENTS} onChange={instrument => set({ instrument })} /></Field>
      <div class="pair">
        <Field label="Kode / nama"><input value={d.code} placeholder="BBCA" autocapitalize="characters" aria-invalid={!!err && !d.code} onInput={e => set({ code: e.currentTarget.value })} /></Field>
        <Field label="Platform (opsional)"><input value={d.platform} placeholder="mis. Bibit" onInput={e => set({ platform: e.currentTarget.value })} /></Field>
      </div>
      <div class="pair">
        {needQty && <Field label={`Jumlah (${unit})`}><input inputMode="decimal" value={qty} placeholder="1" onInput={e => { setQty(e.currentTarget.value); setErr(''); }} /></Field>}
        <Field label={needQty ? 'Nilai total' : 'Nilai diterima'}><input inputMode="decimal" value={amt} placeholder="mis. 4,4jt" aria-invalid={!!err && !(parseAmt(amt) > 0)} onInput={e => { setAmt(e.currentTarget.value); setErr(''); }} /></Field>
      </div>
      <Field label="Tanggal"><input type="date" value={d.date} max="2100-12-31" onInput={e => set({ date: e.currentTarget.value })} /></Field>
      <AccountChips accounts={accs} value={d.accountId} label={d.kind === 'Beli' ? 'Dibayar dari rekening' : 'Masuk ke rekening'} onChange={accountId => set({ accountId })} />
      {err && <p class="ferr m0" role="alert">{err}</p>}
      <p class="mut sm m0">Saham dihitung per lot (1 lot = 100 lembar). Dividen dan kupon cukup isi nilainya.</p>
    </Sheet>
  );
}
