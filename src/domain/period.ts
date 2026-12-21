// Periode anggaran mengikuti tanggal gajian (dipindah dari v3: payD, pStart, pRange, periodOf).
// Gajian tgl 25 -> periode "2026-12" = 25 Nov s.d. 24 Des.

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => ymd(new Date());
export const parseD = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Tanggal gajian yang valid (1–31), selain itu dianggap tanggal 1. */
export const normPayday = (p: unknown) => {
  const n = Math.round(Number(p) || 1);
  return n >= 1 && n <= 31 ? n : 1;
};

const pStart = (payday: number, y: number, m: number) =>
  new Date(y, m, Math.min(payday, new Date(y, m + 1, 0).getDate()));

/** Rentang tanggal [awal, akhir] untuk periode "YYYY-MM". */
export function periodRange(key: string, payday: number): [string, string] {
  const [y, m] = key.split('-').map(Number);
  if (payday === 1) return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))];
  const end = pStart(payday, y, m - 1);
  end.setDate(end.getDate() - 1);
  return [ymd(pStart(payday, y, m - 2)), ymd(end)];
}

/** Periode "YYYY-MM" tempat tanggal ds jatuh. */
export function periodOf(ds: string, payday: number): string {
  const d = parseD(ds), y = d.getFullYear(), m = d.getMonth();
  const k = new Date(y, payday > 1 && d >= pStart(payday, y, m) ? m + 1 : m, 1);
  return k.getFullYear() + '-' + pad(k.getMonth() + 1);
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
