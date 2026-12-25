// Aksi cadangan yang dipakai di beberapa layar (Pengaturan, Beranda, Sambutan).
import { useRef, useState } from 'preact/hooks';
import { db } from '../db';
import { backupName, exportV4, inspectBackup, restoreBackup } from '../db/backup';
import { setSetting } from '../db/budget';
import { Confirm } from '../sheets/Misc';

type Toast = (text: string) => void;

export function download(name: string, text: string, type: string) {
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
