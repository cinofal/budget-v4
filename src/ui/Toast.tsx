import { useEffect } from 'preact/hooks';

export interface ToastMsg { id: number; text: string; undo?: () => unknown }

/** Notifikasi singkat di atas menu bawah. Hilang sendiri; tombol Urungkan bila ada undo. */
export function Toast({ msg, onClose }: { msg: ToastMsg | null; onClose: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onClose, msg.undo ? 5000 : 2500);
    return () => clearTimeout(t);
  }, [msg?.id]);
  if (!msg) return null;
  return (
    <div class="toast" role="status" aria-live="polite">
      <span class="msg">{msg.text}</span>
      {msg.undo && <button class="act" onClick={async () => { await msg.undo!(); onClose(); }}>Urungkan</button>}
      <button class="x" aria-label="Tutup" onClick={onClose}>×</button>
    </div>
  );
}
