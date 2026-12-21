import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { db } from '../db';
import { setPin, validPin } from '../db/pin';
import { Sheet } from '../ui/kit';
import { PinPad } from '../ui/PinPad';

/** Konfirmasi umum (Atur ulang?, Hapus semua data?, Pulihkan data?). */
export function Confirm({ title, children, okLabel, danger, onOk, onClose }: { title: string; children: ComponentChildren; okLabel: string; danger?: boolean; onOk: () => unknown; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title={title} onClose={onClose} actions={<>
      <button class="btn g" onClick={onClose}>Batal</button>
      <button class={'btn' + (danger ? ' r' : '')} disabled={busy} onClick={async () => { setBusy(true); try { await onOk(); } finally { setBusy(false); } }}>{okLabel}</button>
    </>}>
      <div class="mut">{children}</div>
    </Sheet>
  );
}

export function MoveSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Pindah ke HP baru" onClose={onClose} actions={<button class="btn" onClick={onClose}>Mengerti</button>}>
      <p class="mut">Login Chrome saja tidak memindahkan data aplikasi ini. Pindahkan lewat file cadangan:</p>
      <ol class="steps">
        <li><b>Di HP lama:</b> Pengaturan → Cadangkan ke Drive / WA.</li>
        <li><b>Di HP baru:</b> unduh file <b>budget-cadangan-….json</b> dari Drive atau WA.</li>
        <li>Buka aplikasi ini → <b>Pulihkan</b> → pilih file tadi. Semua data kembali.</li>
      </ol>
    </Sheet>
  );
}

/** Buat PIN: ketik, lalu ulangi sekali. */
export function PinSetup({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [first, setFirst] = useState(''), [err, setErr] = useState('');
  return (
    <Sheet title="Buat PIN" onClose={onClose} actions={<button class="btn g" onClick={onClose}>Batal</button>}>
      <PinPad key={first ? 2 : 1} title={first ? 'Ulangi PIN' : 'Ketik PIN baru'} sub="4–6 angka, lalu OK. PIN tidak bisa dipulihkan, jadi simpan cadangan dulu." error={err}
        onDone={async p => {
          if (!validPin(p)) { setErr('PIN harus 4–6 angka.'); return; }
          if (!first) { setFirst(p); setErr(''); return; }
          if (p !== first) { setFirst(''); setErr('PIN tidak sama. Ulangi dari awal.'); return; }
          await setPin(db, p); onDone(); return true;
        }} />
    </Sheet>
  );
}
