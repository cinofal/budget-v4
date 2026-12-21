import { useState } from 'preact/hooks';
import { db } from '../db';
import { deletePos, savePos } from '../db/budget';
import type { Category, Group } from '../db/schema';
import { GROUPS, planValue, type PlanKey } from '../domain/budget';
import { parseAmt, rp } from '../domain/money';
import { Chips, Field, Sheet } from '../ui/kit';
import type { Done } from './TxSheet';

/** Tambah / ubah pos anggaran untuk rencana yang sedang dilihat. */
export function PosSheet({ pos, plan, onClose, onDone }: { pos: Partial<Category>; plan: PlanKey; onClose: () => void; onDone: Done }) {
  const [name, setName] = useState(pos.name || '');
  const [group, setGroup] = useState<Group>(pos.group || 'Kebutuhan');
  const [amt, setAmt] = useState(pos.id ? String(planValue(pos as Category, plan)) : '');
  const [err, setErr] = useState('');
  const amount = parseAmt(amt);

  const save = async () => {
    try {
      const base = { planNow: pos.planNow || 0, planLater: pos.planLater || 0 };
      await savePos(db, { ...pos, ...base, name, group, [plan === 'later' ? 'planLater' : 'planNow']: amount } as Category);
      onDone(pos.id ? 'Pos disimpan.' : 'Pos ditambahkan.');
    } catch (e) { setErr((e as Error).message); }
  };
  const del = async () => onDone(`Pos ${pos.name} dihapus.`, await deletePos(db, pos.id!));

  return (
    <Sheet title={pos.id ? 'Ubah pos' : 'Tambah pos'} onClose={onClose}
      actions={<><button class="btn g" onClick={onClose}>Batal</button><button class="btn" onClick={save}>Simpan</button></>}>
      <Field label="Nama pos" error={err}><input value={name} aria-invalid={!!err} onInput={e => { setName(e.currentTarget.value); setErr(''); }} placeholder="mis. Listrik" /></Field>
      <Field label="Kelompok" group><Chips label="Kelompok" value={group} options={GROUPS} onChange={g => setGroup(g as Group)} /></Field>
      <Field label={`Anggaran per bulan (${plan === 'later' ? 'rencana nanti' : 'rencana sekarang'})`}>
        <input inputMode="decimal" value={amt} onInput={e => setAmt(e.currentTarget.value)} placeholder="mis. 230rb" />
        {amount > 0 && <span class="mut">= {rp(amount)}</span>}
      </Field>
      {pos.id && <button class="btn r" style="width:100%" onClick={del}>Hapus pos</button>}
      {pos.id && <p class="mut" style="font-size:13px">Transaksi lama dengan pos ini tetap tersimpan.</p>}
    </Sheet>
  );
}
