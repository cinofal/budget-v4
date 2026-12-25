import type { InvestmentTx } from '../db/schema';

// Dipindah dari v3 (portfolio, portVal, renderInv): modal rata-rata, saham per lot (100 lembar).
export const KINDS = ['Beli', 'Jual', 'Dividen', 'Kupon/bunga'] as const;
export const INSTRUMENTS = ['Saham', 'Reksa dana', 'Emas', 'Lainnya'];
export const qtyUnit = (ins: string) => (ins === 'Saham' ? 'lot' : ins === 'Emas' ? 'gram' : 'unit');
export const priceUnit = (ins: string) => (ins === 'Saham' ? 'lembar' : qtyUnit(ins));
const mult = (ins: string) => (ins === 'Saham' ? 100 : 1);
const EPS = 1e-9;

/** "1.250,5" -> 1250.5 (format Indonesia, sama dengan v3). */
export const dec = (s: unknown) => Number(String(s ?? '').replace(/\./g, '').replace(',', '.')) || 0;

export interface Holding { code: string; instrument: string; qty: number; cost: number; div: number; real: number }

export function portfolio(txs: InvestmentTx[]): Holding[] {
  const H: Record<string, Holding> = {};
  for (const t of [...txs].sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts)) {
    const k = (t.code || '?').toUpperCase();
    const h = (H[k] ||= { code: k, instrument: t.instrument, qty: 0, cost: 0, div: 0, real: 0 });
    if (t.kind === 'Beli') { h.qty += t.qty; h.cost += t.amount; }
    else if (t.kind === 'Jual') { const avg = h.qty ? h.cost / h.qty : 0; h.real += t.amount - avg * t.qty; h.cost -= avg * t.qty; h.qty -= t.qty; }
    else h.div += t.amount;
  }
  return Object.values(H);
}

export const isOpen = (h: Holding) => h.qty > EPS;
/** Nilai sekarang; tanpa harga dihitung pakai modal. */
export const holdingValue = (h: Holding, price?: number) => (price ? h.qty * mult(h.instrument) * price : h.cost);

export function summary(hs: Holding[], prices: Record<string, number>) {
  let value = 0, cost = 0, missing = 0, div = 0, real = 0;
  for (const h of hs) {
    div += h.div; real += h.real;
    if (!isOpen(h)) continue;
    cost += h.cost; value += holdingValue(h, prices[h.code]);
    if (!prices[h.code]) missing++;
  }
  return { value, cost, pl: value - cost, plPct: cost ? ((value - cost) / cost) * 100 : 0, div, real, missing };
}

/** Jumlah yang masih dimiliki untuk satu kode, tanpa menghitung transaksi `exceptId` (saat mengubah). */
export const ownedQty = (txs: InvestmentTx[], code: string, exceptId?: string) =>
  portfolio(txs.filter(t => t.id !== exceptId)).find(h => h.code === code.toUpperCase())?.qty || 0;
