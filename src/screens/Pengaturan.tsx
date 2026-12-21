import { useRef, useState } from 'preact/hooks';
import { db } from '../db';
import { backupName, csvText, daysSince, exportV4, inspectBackup, resetBudget, restoreBackup, wipeAll } from '../db/backup';
import { removePin } from '../db/pin';
import { setSetting } from '../db/budget';
import { today } from '../domain/period';
import { useLive } from '../ui/useLive';
import { useSettings } from '../ui/data';
import { Confirm, MoveSheet, PinSetup } from '../sheets/Misc';

type Toast = (text: string) => void;
const VERSION = '4.0.0';

function download(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Bagikan file cadangan (Drive / WA); kalau HP tidak mendukung, unduh. */
export async function shareBackup(toast: Toast, forceDownload = false) {
  const text = JSON.stringify(await exportV4(db)), name = backupName();
  try {
    const file = new File([text], name, { type: 'application/json' });
    if (!forceDownload && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Cadangan Budget Bulanan' });
      await setSetting(db, 'lastBackupAt', new Date().toISOString());
      return toast('Cadangan dikirim. Pastikan tersimpan di Drive.');
    }
  } catch (e) { if ((e as Error).name === 'AbortError') return; }
  download(name, text, 'application/json');
  await setSetting(db, 'lastBackupAt', new Date().toISOString());
  toast(forceDownload ? 'File cadangan diunduh ke folder Download.' : 'HP ini tidak mendukung Bagikan, jadi file diunduh ke folder Download. Simpan ke Drive dari sana.');
}

/** Tombol Pulihkan: pilih file -> konfirmasi -> ganti data. Dipakai di Pengaturan dan Sambutan. */
export function RestoreButton({ toast, class: cls = 'btn', onRestored }: { toast: Toast; class?: string; onRestored?: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ o: any; info: ReturnType<typeof inspectBackup> } | null>(null);
  const pick = async (e: Event) => {
    const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
    el.value = '';
    if (!f) return;
    try { const o = JSON.parse(await f.text()); setFile({ o, info: inspectBackup(o) }); }
    catch { toast('File tidak dikenali. Pilih file budget-cadangan-….json dari aplikasi ini.'); }
  };
  return (
    <>
      <button class={cls} onClick={() => ref.current?.click()}>Pulihkan</button>
      <input ref={ref} type="file" accept=".json,application/json" hidden aria-label="Pilih file cadangan" onChange={pick} />
      {file && <Confirm title="Pulihkan data?" okLabel="Pulihkan" onClose={() => setFile(null)}
        onOk={async () => {
          try { await restoreBackup(db, file.o); toast(`Data dipulihkan: ${file.info.transactions} transaksi.`); setFile(null); onRestored?.(); location.hash = 'beranda'; }
          catch { setFile(null); toast('Gagal memulihkan. Data di HP ini tidak berubah.'); }
        }}>
        File berisi {file.info.transactions} transaksi{file.info.savedAt ? `, dicadangkan ${new Date(file.info.savedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}. Data di HP ini akan diganti isi file tersebut.
      </Confirm>}
    </>
  );
}

export function Pengaturan({ toast, onWiped }: { toast: Toast; onWiped: () => void }) {
  const st = useSettings();
  const hasPin = !!st.raw.pinHash;
  const n = useLive(() => db.transactions.count(), [], 0) || 0;
  const days = daysSince(st.raw.lastBackupAt);
  const [sheet, setSheet] = useState<null | 'pin' | 'move' | 'reset' | 'wipe'>(null);
  const close = () => setSheet(null);

  const csv = async () => csvText(await db.transactions.toArray(), st.payday);

  return (
    <>
      <div class="top"><a class="iconbtn" href="#beranda" aria-label="Kembali ke Beranda">←</a><h1 style="margin:0">Pengaturan</h1></div>

      <div class="sh"><b>Data & cadangan</b></div>
      <section class="card">
        <div class="status"><i class={days === null || days >= 7 ? 'late' : ''} />{days === null ? 'Belum pernah dicadangkan' : days === 0 ? 'Dicadangkan hari ini' : `Dicadangkan ${days} hari lalu`}</div>
        <p class="mut" style="font-size:13px">Data hanya tersimpan di HP ini ({n} transaksi). Cadangkan seminggu sekali supaya aman kalau data browser terhapus atau ganti HP.</p>
        <button class="btn" style="width:100%" onClick={() => shareBackup(toast)}>Cadangkan ke Drive / WA</button>
        <div class="btngrid">
          <button class="btn" onClick={() => shareBackup(toast, true)}>Unduh file</button>
          <RestoreButton toast={toast} />
          <button class="btn" onClick={async () => { download(`budget-transaksi-${today()}.csv`, '\ufeff' + (await csv()), 'text/csv'); toast('CSV diunduh, bisa dibuka di Excel.'); }}>Unduh CSV</button>
          <button class="btn" onClick={async () => { try { await navigator.clipboard.writeText(await csv()); toast(`${n} transaksi tersalin.`); } catch { toast('Browser menolak menyalin.'); } }}>Salin CSV</button>
        </div>
      </section>

      <div class="sh"><b>Keamanan</b></div>
      <section class="card"><div class="srow">
        <span class="sp"><b>Kunci dengan PIN</b><br /><small class="mut">{hasPin ? 'Aktif. Aplikasi minta PIN setiap dibuka.' : 'Minta PIN 4–6 angka setiap aplikasi dibuka.'}</small></span>
        {hasPin ? <button class="btn g" style="background:var(--soft)" onClick={async () => { await removePin(db); toast('PIN dimatikan.'); }}>Matikan</button>
          : <button class="btn" onClick={() => setSheet('pin')}>Aktifkan</button>}
      </div></section>

      <div class="sh"><b>Bantuan</b></div>
      <section class="card" style="padding:4px 18px">
        <button class="slink" onClick={() => setSheet('move')}>Cara pindah ke HP baru <span>→</span></button>
        <a class="slink" href="#tutorial">Lihat tutorial lagi <span>→</span></a>
      </section>

      <div class="sh"><b>Atur ulang</b></div>
      <section class="card">
        <div class="srow"><span class="sp"><b>Atur ulang anggaran</b><br /><small class="mut">Anggaran dikosongkan, transaksi tetap aman.</small></span>
          <button class="btn g" style="background:var(--soft)" onClick={() => setSheet('reset')}>Atur ulang</button></div>
        <div class="srow"><span class="sp"><b style="color:var(--red)">Hapus semua data</b><br /><small class="mut">Anggaran, transaksi, dan investasi dihapus dari HP ini.</small></span>
          <button class="btn r" onClick={() => setSheet('wipe')}>Hapus</button></div>
      </section>
      <p class="mut" style="text-align:center;font-size:12px;margin-top:18px">Budget Bulanan v{VERSION}</p>

      {sheet === 'pin' && <PinSetup onClose={close} onDone={() => { close(); toast('PIN aktif. Aplikasi terkunci saat dibuka.'); }} />}
      {sheet === 'move' && <MoveSheet onClose={close} />}
      {sheet === 'reset' && <Confirm title="Atur ulang anggaran?" okLabel="Atur ulang" onClose={close}
        onOk={async () => { await resetBudget(db); close(); location.hash = 'anggaran'; }}>Semua pos dan angka anggaran (rencana sekarang & nanti) dikosongkan. Transaksi dan investasi tetap aman.</Confirm>}
      {sheet === 'wipe' && <Confirm title="Hapus semua data?" okLabel="Hapus semua" danger onClose={close}
        onOk={async () => { await wipeAll(db); close(); onWiped(); }}>{n} transaksi, anggaran, dan data investasi akan dihapus dari HP ini dan tidak bisa dikembalikan. Pastikan sudah punya file cadangan.</Confirm>}
    </>
  );
}
