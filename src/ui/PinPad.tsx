import { useEffect, useState } from 'preact/hooks';

/** PIN pad (komponen Figma "PIN Pad"): titik terisi, angka 0–9, Hapus. onDone dipanggil saat panjang tercapai. */
export function PinPad({ title, sub, error, length = 4, maxLength = 6, onDone, disabled }: {
  title: string; sub?: string; error?: string; length?: number; maxLength?: number; disabled?: boolean;
  onDone: (pin: string) => Promise<boolean | void> | boolean | void;
}) {
  const [pin, setPin] = useState('');
  const submit = async (p: string) => { if ((await onDone(p)) !== true) setPin(''); };
  const press = (k: string) => {
    if (disabled) return;
    if (k === 'del') return setPin(p => p.slice(0, -1));
    const p = (pin + k).slice(0, maxLength);
    setPin(p);
    if (p.length === maxLength) submit(p);
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter' && pin.length >= length) submit(pin); };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  });
  return (
    <div class="ppad">
      <div class="ptitle">{title}</div>
      <div class={'psub' + (error ? ' ferr' : '')} role={error ? 'alert' : undefined}>{error || sub}</div>
      <div class="pdots" aria-label={`${pin.length} angka terisi`}>
        {Array.from({ length: Math.max(length, pin.length) }, (_, i) => <i class={i < pin.length ? 'on' : error ? 'bad' : ''} />)}
      </div>
      <div class="pkeys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(k => <button type="button" onClick={() => press(k)}>{k}</button>)}
        <button type="button" class="ok" disabled={pin.length < length} onClick={() => submit(pin)} aria-label="OK">OK</button>
        <button type="button" onClick={() => press('0')}>0</button>
        <button type="button" class="del" onClick={() => press('del')} aria-label="Hapus angka">Hapus</button>
      </div>
    </div>
  );
}
