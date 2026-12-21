import { useState } from 'preact/hooks';
import { checkPin, type PinCfg } from '../db/pin';
import { PinPad } from '../ui/PinPad';

/** Layar kunci. 5 kali salah -> tunggu 30 detik (sama dengan v3). Lupa PIN -> hapus semua data. */
export function Lock({ cfg, onUnlock, onWipe }: { cfg: PinCfg; onUnlock: () => void; onWipe: () => void }) {
  const [fails, setFails] = useState(0), [err, setErr] = useState(''), [until, setUntil] = useState(0), [forgot, setForgot] = useState(false), [armed, setArmed] = useState(false);
  if (forgot) return (
    <div class="lock" role="dialog" aria-modal="true" aria-label="Lupa PIN">
      <div class="ppad"><div class="ptitle">Lupa PIN?</div>
        <p class="psub" style="max-width:300px;margin:8px auto 0">PIN tidak bisa dipulihkan. Satu-satunya cara: hapus semua data di HP ini, lalu pulihkan dari file cadangan terakhir.</p></div>
      <button class="btn r" style="margin-top:20px" onClick={() => (armed ? onWipe() : setArmed(true))}>{armed ? 'Ketuk lagi untuk menghapus semua data' : 'Hapus semua data'}</button>
      <button class="btn g" style="margin-top:8px" onClick={() => { setForgot(false); setArmed(false); }}>Kembali</button>
    </div>
  );
  return (
    <div class="lock" role="dialog" aria-modal="true" aria-label="Budget Bulanan terkunci">
      <PinPad title="Masukkan PIN" sub="Budget Bulanan terkunci" error={err}
        onDone={async p => {
          if (Date.now() < until) { setErr('Tunggu sebentar, lalu coba lagi.'); return; }
          if (await checkPin(cfg, p)) { onUnlock(); return true; }
          const f = fails + 1;
          if (f >= 5) { setUntil(Date.now() + 30000); setFails(0); setErr('5 kali salah. Coba lagi dalam 30 detik.'); }
          else { setFails(f); setErr(`PIN salah. ${5 - f} kali lagi sebelum harus menunggu 30 detik.`); }
        }} />
      <button class="link" onClick={() => setForgot(true)}>Lupa PIN?</button>
    </div>
  );
}
