// Dipindah dari v3 (rp, num, parseAmt) tanpa mengubah perilaku.

/** Format rupiah: 7500000 -> "Rp7.500.000", negatif pakai tanda minus "−". */
export const rp = (n: number): string =>
  (n < 0 ? '−' : '') + 'Rp' + Math.round(Math.abs(n)).toLocaleString('id-ID');

/** Ambil digit saja: "Rp7.500.000" -> 7500000. */
export const num = (s: unknown): number => Number(String(s).replace(/[^\d]/g, '')) || 0;

/** Baca jumlah bebas: "25rb", "7,5jt", "1.250.000", "2 juta" -> rupiah bulat. */
export const parseAmt = (input: unknown): number => {
  const s = String(input || '').toLowerCase();
  const m = s.match(/(\d+(?:[.,]\d+)*)\s*(rb|ribu|k|jt|juta|m|miliar)?\b/);
  if (!m) return 0;
  const u = m[2] || '';
  const n = u
    ? Number(m[1].replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'))
    : Number(m[1].replace(/[.,]/g, ''));
  const mult = /^(rb|ribu|k)$/.test(u) ? 1e3 : /^(jt|juta)$/.test(u) ? 1e6 : /^(m|miliar)$/.test(u) ? 1e9 : 1;
  return Math.round(n * mult) || 0;
};
