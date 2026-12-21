import { useState } from 'preact/hooks';
import { db } from '../db';
import { applySuggestion, DEFAULT_POS, setSetting } from '../db/budget';
import { GROUPS } from '../domain/budget';
import { parseAmt, rp } from '../domain/money';
import { CatIcon, Field } from '../ui/kit';
import { MoveSheet } from '../sheets/Misc';
import { RestoreButton } from './Pengaturan';

const Dots = ({ i }: { i: number }) => <div class="odots" aria-hidden="true"><i class={i === 0 ? 'on' : ''} /><i class={i === 1 ? 'on' : ''} /></div>;
const round = (g: number, s: number) => Math.round((g * s) / 10000) * 10000;

/** Tutorial 2 layar. onEnd: lanjut ke sambutan (pengguna baru) atau kembali (dari Pengaturan). */
export function Tutorial({ onEnd }: { onEnd: () => void }) {
  const [i, setI] = useState(0);
  return (
    <main class="ob">
      {i === 0 ? <>
        <section class="card" style="text-align:center">
          <div class="quick" style="margin:0"><input value="makan siang 25rb qris" readOnly aria-label="Contoh ketik cepat" /></div>
          <p class="mut">↓</p>
          <div class="tx" style="cursor:default"><CatIcon name="makan" group="Kebutuhan" /><span class="sp"><b>Makan siang</b><small class="mut">Makan · QRIS</small></span><b>−Rp25.000</b></div>
          <small class="mut">Kenal: rb, jt, qris, gopay, ovo, dana, tunai</small>
        </section>
        <div class="grow" />
        <h1>Catat secepat kirim chat</h1>
        <p class="mut">Tulis di kolom Ketik cepat, misalnya “makan siang 25rb qris”. Jumlah, kategori, dan cara bayar terisi sendiri. Kamu tinggal cek, lalu Simpan.</p>
        <Dots i={0} />
        <div style="display:flex;gap:8px"><button class="btn g" onClick={onEnd}>Lewati</button><button class="btn" style="flex:1" onClick={() => setI(1)}>Lanjut</button></div>
      </> : <>
        <section class="card" style="text-align:center;padding:40px 18px">
          <div style="display:flex;justify-content:center"><CatIcon name="tabungan" group="Tabungan" /></div>
          <h2 style="margin:12px 0 4px">Hanya di HP ini</h2>
          <p class="mut" style="margin:0">Tidak ada akun, tidak terhubung ke bank.</p>
        </section>
        <div class="grow" />
        <h1>Datamu tetap milikmu</h1>
        <p class="mut">Semua catatan tersimpan di HP ini saja. Cadangkan seminggu sekali ke Drive atau WhatsApp supaya aman kalau ganti HP.</p>
        <Dots i={1} />
        <button class="btn" onClick={onEnd}>Mulai</button>
      </>}
    </main>
  );
}

/** Sambutan (langkah 1) -> saran anggaran (langkah 2). */
export function Welcome({ toast, onDone }: { toast: (t: string) => void; onDone: (go: 'beranda' | 'anggaran') => void }) {
  const [g, setG] = useState(''), [pay, setPay] = useState(''), [err, setErr] = useState(''), [step, setStep] = useState(1), [move, setMove] = useState(false);
  const salary = parseAmt(g), payday = parseInt(pay, 10) >= 2 && parseInt(pay, 10) <= 31 ? parseInt(pay, 10) : 1;
  const finish = async (s: number, go: 'beranda' | 'anggaran') => {
    await applySuggestion(db, s, payday);
    await setSetting(db, 'tutorialDone', '1');
    onDone(go);
  };

  if (step === 2) {
    const sum = (k: string) => DEFAULT_POS.filter(p => p[1] === k).reduce((a, p) => a + round(salary, p[2]), 0);
    const total = GROUPS.reduce((a, k) => a + sum(k), 0);
    return (
      <main class="ob">
        <small class="mut">Langkah 2 dari 2</small>
        <h1>Ini saran anggaranmu</h1>
        <p class="mut" style="margin:0">Dari gaji {rp(salary)}. Angka per pos bisa diubah kapan saja di Anggaran.</p>
        <section class="card">
          {GROUPS.map(k => (
            <div class="srow"><CatIcon name={k === 'Kebutuhan' ? 'kos' : k === 'Keinginan' ? 'kopi' : 'tabungan'} group={k} />
              <span class="sp"><b>{k}</b><br /><small class="mut">{Math.round((sum(k) / salary) * 100)}% dari gaji</small></span><b>{rp(sum(k))}</b></div>
          ))}
        </section>
        <div style="display:flex;justify-content:space-between;padding:0 4px" class="mut"><span>Sisa jadi cadangan</span><span>{rp(salary - total)}</span></div>
        <div class="grow" />
        <button class="btn" onClick={() => finish(salary, 'beranda')}>Pakai saran ini</button>
        <button class="btn g" onClick={() => finish(salary, 'anggaran')}>Ubah dulu</button>
      </main>
    );
  }

  return (
    <main class="ob">
      <small class="mut">Langkah 1 dari 2</small>
      <h1>Selamat datang 👋</h1>
      <p class="mut" style="margin:0">Berapa gaji bersih yang kamu terima tiap bulan? Aplikasi menyusun saran anggaran yang nanti bisa kamu ubah.</p>
      <Field label="Gaji bersih per bulan" error={err}>
        <input inputMode="decimal" value={g} aria-invalid={!!err} placeholder="mis. 7500000 atau 7,5jt" onInput={e => { setG(e.currentTarget.value); setErr(''); }} />
        {salary > 0 && <span class="mut">= {rp(salary)} per bulan</span>}
      </Field>
      <div class="setrow"><span class="sp"><b>Gajian tiap tanggal</b><br /><small class="mut">Kosongkan kalau tanggal 1.</small></span>
        <input inputMode="numeric" maxLength={2} aria-label="Tanggal gajian" placeholder="1" value={pay} onInput={e => setPay(e.currentTarget.value)} /></div>
      <div class="grow" />
      <button class="btn" onClick={() => (salary > 0 ? setStep(2) : setErr('Isi gaji bersihnya dulu (angka, mis. 7500000 atau 7,5jt), atau pilih Isi sendiri.'))}>Lanjut</button>
      <div style="display:flex;gap:8px">
        <button class="btn g" style="flex:1" onClick={() => finish(0, 'anggaran')}>Isi sendiri</button>
        <RestoreButton toast={toast} class="btn g" onRestored={() => setSetting(db, 'tutorialDone', '1').then(() => onDone('beranda'))} />
      </div>
      <button class="link" onClick={() => setMove(true)}>Pindah dari HP lama? →</button>
      {move && <MoveSheet onClose={() => setMove(false)} />}
    </main>
  );
}
