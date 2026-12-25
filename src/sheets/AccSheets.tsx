import { useState } from 'preact/hooks';
import { db } from '../db';
import { deleteAccount, setPosAccount, setupAccounts, updateAccount, type SetupRow } from '../db/accounts';
import type { Account } from '../db/schema';
import { parseAmt, rp } from '../domain/money';
import { Chips, Field, Sheet } from '../ui/kit';
import { useCats } from '../ui/data';
import type { Done } from './TxSheet';

const SLOTS: [string, Account['role'], string][] = [
  ['Rekening utama · gaji masuk ke sini', '', 'mis. BRI'],
  ['Rekening dana darurat', 'darurat', 'mis. BSI'],
  ['Rekening investasi', 'investasi', 'mis. Bank Jago'],
];
const opt = (s: string) => (s.trim() ? parseAmt(s) : undefined);

/** Atur rekening (Figma S13): nama, saldo sekarang, biaya admin. Yang kosong dilewati. */
export function AccSetupSheet({ onClose, onDone }: { onClose: () => void; onDone: Done }) {
  const [rows, setRows] = useState(SLOTS.map(([label, role, ph]) => ({ label, role, ph, name: '', bal: '', fee: '' })));
  const [err, setErr] = useState('');
  const set = (i: number, p: Partial<(typeof rows)[0]>) => { setRows(r => r.map((x, j) => (j === i ? { ...x, ...p } : x))); setErr(''); };
  const save = async () => {
    try {
      const acc = await setupAccounts(db, rows.map((r): SetupRow => ({ name: r.name, role: r.role, balance: opt(r.bal), fee: opt(r.fee) })));
      onDone(`${acc.length} rekening disimpan.`);
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Sheet title="Atur rekening" onClose={onClose}
      actions={<><button class="btn g" onClick={onClose}>Batal</button><button class="btn" onClick={save}>Simpan</button></>}>
      <p class="mut sm m0">Tulis nama rekening, saldonya sekarang (lihat di aplikasi bank), dan biaya admin bulanan kalau ada. Kosongkan yang tidak dipakai.</p>
      {rows.map((r, i) => (
        <fieldset class="accset">
          <legend>{r.label}</legend>
          <div class="pair">
            <Field label="Nama"><input value={r.name} placeholder={r.ph} aria-label={'Nama ' + r.label} onInput={e => set(i, { name: e.currentTarget.value })} /></Field>
            <Field label="Saldo sekarang"><input inputMode="decimal" value={r.bal} placeholder="opsional" aria-label={'Saldo ' + r.label} onInput={e => set(i, { bal: e.currentTarget.value })} /></Field>
          </div>
          <Field label="Biaya admin per bulan (opsional)"><input inputMode="decimal" value={r.fee} placeholder="mis. 12.500" aria-label={'Biaya admin ' + r.label} onInput={e => set(i, { fee: e.currentTarget.value })} /></Field>
        </fieldset>
      ))}
      <button class="link" onClick={() => setRows(r => [...r, { label: 'Rekening lain', role: '', ph: 'mis. GoPay', name: '', bal: '', fee: '' }])}>+ Tambah rekening lain</button>
      {err && <p class="ferr m0" role="alert">{err}</p>}
      <p class="mut sm m0">Saldo boleh dikosongkan dan diisi nanti dari Beranda → Saldo rekening.</p>
    </Sheet>
  );
}

const ROLES: [Account['role'], string][] = [['', 'Biasa'], ['darurat', 'Dana darurat'], ['investasi', 'Investasi']];

/** Detail rekening (Figma S14) + konfirmasi hapus (S15). Semua isian disimpan sekaligus lewat Simpan. */
export function AccSheet({ acc, bal, isPay, onClose, onDone }: { acc: Account; bal: number | null; isPay: boolean; onClose: () => void; onDone: Done }) {
  const cats = useCats();
  const [name, setName] = useState(acc.name);
  const [sync, setSync] = useState('');
  const [fee, setFee] = useState(acc.adminFee ? acc.adminFee.toLocaleString('id-ID') : '');
  const [day, setDay] = useState(acc.adminDay ? String(acc.adminDay) : '');
  const [role, setRole] = useState(acc.role);
  const [err, setErr] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);

  const save = async () => {
    if (!name.trim()) return setErr('Nama rekening belum diisi.');
    const d = parseInt(day, 10);
    await updateAccount(db, acc.id, {
      name: name.trim(), role, adminFee: parseAmt(fee) || 0, ...(d >= 1 && d <= 31 ? { adminDay: d } : { adminDay: undefined }),
      ...(sync.trim() ? { balanceBase: parseAmt(sync), balanceAt: Date.now() } : {}),
    });
    onDone('Rekening disimpan.');
  };
  const del = async () => onDone(`Rekening ${acc.name} dihapus.`, await deleteAccount(db, acc.id));

  if (confirmDel) return (
    <Sheet title={`Hapus rekening ${acc.name}?`} onClose={() => setConfirmDel(false)}
      actions={<><button class="btn g" onClick={() => setConfirmDel(false)}>Batal</button><button class="btn r" onClick={del}>Hapus</button></>}>
      <p class="mut">{acc.name} dihapus dari daftar rekening. Transaksi lama tetap ada, hanya tidak lagi terhubung ke rekening ini. Pos yang dibayar dari {acc.name} pindah ke rekening tempat gaji masuk.</p>
    </Sheet>
  );

  return (
    <Sheet title={`Rekening ${acc.name}`} onClose={onClose}
      actions={<><button class="btn r" onClick={() => setConfirmDel(true)}>Hapus</button><button class="btn g" onClick={onClose}>Batal</button><button class="btn" onClick={save}>Simpan</button></>}>
      <Field label="Nama rekening" error={err}><input value={name} aria-invalid={!!err} onInput={e => { setName(e.currentTarget.value); setErr(''); }} /></Field>
      <Field label="Saldo di aplikasi bank sekarang">
        <input inputMode="decimal" value={sync} placeholder={bal != null ? bal.toLocaleString('id-ID') : 'mis. 2.350.000'} autoFocus={bal == null} onInput={e => setSync(e.currentTarget.value)} />
        {sync.trim() && <span class="mut">= {rp(parseAmt(sync))}</span>}
      </Field>
      <p class="mut sm m0">{acc.balanceAt ? `Terakhir disamakan ${new Date(acc.balanceAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}. ` : ''}Setelah ini, transaksi dari rekening ini dan transfer gajian menambah/mengurangi saldo otomatis.</p>
      <div class="pair">
        <Field label="Biaya admin per bulan"><input inputMode="decimal" value={fee} placeholder="mis. 12.500" onInput={e => setFee(e.currentTarget.value)} /></Field>
        <Field label="Dipotong tanggal"><input inputMode="numeric" maxLength={2} value={day} placeholder="akhir bulan" onInput={e => setDay(e.currentTarget.value)} /></Field>
      </div>
      <p class="mut sm m0">Dicatat otomatis sebagai pengeluaran "Biaya admin bank" tiap bulan, dan saldo ikut berkurang. Kosongkan untuk menghentikan.</p>
      <Field label="Peran" group><Chips label="Peran" value={ROLES.find(r => r[0] === role)![1]} options={ROLES.map(r => r[1])} onChange={l => setRole(ROLES.find(r => r[1] === l)![0])} /></Field>
      <Field label="Pos yang dibayar dari rekening ini" group>
        <div class="chips">
          {cats.map(c => {
            const on = c.accountId === acc.id || (isPay && !c.accountId);
            return <button type="button" class={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setPosAccount(db, c.id, on ? undefined : acc.id)}>{c.name}</button>;
          })}
        </div>
      </Field>
      <p class="mut sm m0">Pos yang tidak dipilih ikut rekening tempat gaji masuk.</p>
    </Sheet>
  );
}
