// Komponen = komponen di Figma (halaman "Design System"): Category Icon, Sheet, Segmented, Chip, Nav Bar, Transaction Row, Meter.
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { iconKey } from '../domain/quickEntry';
import { parseAmt, rp } from '../domain/money';
import { monthLabel, shiftMonth } from '../domain/budget';
import type { Transaction } from '../db/schema';

const P: Record<string, string> = {home:'M4 11l8-7 8 7v9h-5v-6H9v6H4z',bolt:'M13 3L5 14h6l-1 7 8-11h-6z',bowl:'M4 11h16a8 8 0 0 1-16 0zM9 4c-1 1 1 2 0 4M13 4c-1 1 1 2 0 4',bus:'M6 4h12a2 2 0 0 1 2 2v10H4V6a2 2 0 0 1 2-2zM4 11h16M7 20v-4M17 20v-4',wifi:'M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M9 16a4.5 4.5 0 0 1 6 0M12 19.5v.01',drop:'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',shirt:'M8 4l4 2 4-2 4 4-3 3v9H7v-9L4 8z',cup:'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11h2a2 2 0 0 1 0 4h-2M8 3.5v2.5M12 3.5v2.5',card:'M3 6h18v12H3zM3 10h18M7 15h4',fit:'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',shield:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',chart:'M4 19h16M5 15l4-4 3 3 7-7M15 7h4v4',wallet:'M3 7h16a2 2 0 0 1 2 2v10H3zM3 7l12-3v3M16 13h2',dots:'M6 12h.01M12 12h.01M18 12h.01',bank:'M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18',
  rekap:'M5 20V11M12 20V5M19 20v-6',anggaran:'M12 3.5V12l6 4.5M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z',invest:'M4 18l5-5 4 3 7-8M15 8h5v5',plus:'M12 5v14M5 12h14',gear:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.82 1.17V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 3.18 14H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 2.82 1.17l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 20.91 10H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'};

export const Icon = ({ k, size = 21 }: { k: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={P[k] || P.dots} /></svg>
);

/** group: Kebutuhan | Keinginan | Tabungan | in | x */
export const CatIcon = ({ name, group }: { name: string; group: string }) => (
  <span class={`ic g-${group}`}><Icon k={iconKey(name)} /></span>
);

export function Sheet({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ComponentChildren; actions?: ComponentChildren }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  return (
    <div class="ov" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
        {actions && <div class="acts">{actions}</div>}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div class="segm" role="radiogroup">
      {options.map(([v, l]) => (
        <button type="button" role="radio" aria-checked={v === value} class={v === value ? 'on ' + v : ''} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Chips({ value, options, onChange, label }: { value: string; options: string[]; onChange: (v: string) => void; label: string }) {
  return (
    <div class="chips" role="radiogroup" aria-label={label}>
      {options.map(o => <button type="button" role="radio" aria-checked={o === value} class={'chip' + (o === value ? ' on' : '')} onClick={() => onChange(o)}>{o}</button>)}
    </div>
  );
}

/** group=true untuk isi berupa tombol (chip): pakai <div>, karena <label> memberi nama labelnya ke tombol pertama. */
export function Field({ label, error, group, children }: { label: string; error?: string; group?: boolean; children: ComponentChildren }) {
  const body = <><span class="mut">{label}</span>{children}{error && <span class="ferr" role="alert">{error}</span>}</>;
  return group ? <div class="field">{body}</div> : <label class="field">{body}</label>;
}

export const Meter = ({ ratio, color }: { ratio: number; color: string }) => (
  <div class="meter"><i style={{ width: Math.min(1, Math.max(0, ratio)) * 100 + '%', background: ratio > 1 ? 'var(--red)' : color }} /></div>
);

export const TxRow = ({ t, group, onClick }: { t: Transaction; group: string; onClick?: () => void }) => (
  <button class="tx" onClick={onClick}>
    <CatIcon name={t.type === 'in' ? 'gaji' : t.categoryName} group={t.type === 'in' ? 'in' : group} />
    <span class="sp"><b>{t.note || t.categoryName}</b><small class="mut">{t.categoryName} · {t.payMethod} · {new Date(t.date + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</small></span>
    <b class={'amt' + (t.type === 'in' ? ' in' : '')}>{t.type === 'in' ? '+' : '−'}{rp(t.amount)}</b>
  </button>
);

type Tab = 'beranda' | 'rekap' | 'anggaran' | 'investasi';
const TABS: [Tab, string, string][] = [['beranda', 'Beranda', 'home'], ['rekap', 'Rekap', 'rekap'], ['anggaran', 'Anggaran', 'anggaran'], ['investasi', 'Investasi', 'invest']];

export function NavBar({ active, onPlus }: { active: string; onPlus: () => void }) {
  const a = (t: (typeof TABS)[number]) => <a href={'#' + t[0]} class={active === t[0] ? 'on' : ''} aria-current={active === t[0] ? 'page' : undefined}><Icon k={t[2]} size={24} />{t[1]}</a>;
  return (
    <nav class="nav" aria-label="Menu">
      {a(TABS[0])}{a(TABS[1])}
      <button class="plus" aria-label="Catat transaksi" onClick={onPlus}><Icon k="plus" size={28} /></button>
      {a(TABS[2])}{a(TABS[3])}
    </nav>
  );
}

/** Kolom nominal: tampil "1.500.000", terima "1,5jt"/"25rb", simpan saat selesai diketik. */
export function AmountInput({ value, onCommit, label }: { value: number; onCommit: (v: number) => void; label: string }) {
  const fmt = (v: number) => (v ? v.toLocaleString('id-ID') : '0');
  const commit = (e: Event) => {
    const el = e.currentTarget as HTMLInputElement, v = parseAmtLoose(el.value);
    if (v !== value) onCommit(v);
    el.value = fmt(v);
  };
  return <input class="amtin" inputMode="decimal" aria-label={label} value={fmt(value)} key={value}
    onFocus={e => e.currentTarget.select()} onBlur={commit} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />;
}
// "1.500.000" (format tampilan) dan "1,5jt" sama-sama diterima.
const parseAmtLoose = (s: string) => (/[a-z]/i.test(s) ? parseAmt(s) : Number(s.replace(/[^\d]/g, '')) || 0);

export function MonthBar({ month, setMonth, title }: { month: string; setMonth: (m: string) => void; title?: string }) {
  return (
    <div class="top">
      {title && <h1 class="m0">{title}</h1>}
      <button class="mbtn" aria-label="Bulan sebelumnya" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
      <b>{monthLabel(month)}</b>
      <button class="mbtn" aria-label="Bulan berikutnya" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
      <span class="sp" />
      <a class="iconbtn" href="#pengaturan" aria-label="Pengaturan"><Icon k="gear" /></a>
    </div>
  );
}

/** Hiasan latar kartu hero (komponen Figma "Hero Ornament"): cahaya bergradasi, gelombang, kilau. Dekorasi saja. */
export const HeroOrnament = () => (
  <svg class="orn" viewBox="0 0 358 230" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="orn-w"><stop offset="0" stop-color="#fff" stop-opacity=".24" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></radialGradient>
      <radialGradient id="orn-c"><stop offset="0" stop-color="#8cd9ff" stop-opacity=".22" /><stop offset="1" stop-color="#8cd9ff" stop-opacity="0" /></radialGradient>
    </defs>
    <circle class="orn-a" cx="330" cy="10" r="160" fill="url(#orn-w)" />
    <circle class="orn-b" cx="20" cy="250" r="130" fill="url(#orn-c)" />
    <g fill="none" stroke="#fff" stroke-linecap="round">
      <path class="orn-w" d="M-10 196C60 160 120 214 190 178S300 120 370 140" stroke-opacity=".18" stroke-width="2" />
      <path d="M-10 214C70 186 130 230 200 200S300 160 370 172" stroke-opacity=".1" stroke-width="1.5" />
    </g>
    <g fill="#fff"><circle cx="304" cy="44" r="4" fill-opacity=".55" /><circle cx="270" cy="77" r="2.5" fill-opacity=".4" /><circle cx="324" cy="98" r="2" fill-opacity=".35" /></g>
  </svg>
);

/** Pilih rekening untuk transaksi (Figma S1d). Tidak tampil kalau belum ada rekening. */
export function AccountChips({ accounts, value, onChange, label = 'Dari rekening' }: { accounts: { id: string; name: string }[]; value?: string; onChange: (id?: string) => void; label?: string }) {
  if (!accounts.length) return null;
  const NONE = 'Tidak dicatat', cur = accounts.find(a => a.id === value)?.name || NONE;
  return <Field label={label} group><Chips label={label} value={cur} options={[...accounts.map(a => a.name), NONE]} onChange={n => onChange(accounts.find(a => a.name === n)?.id)} /></Field>;
}
