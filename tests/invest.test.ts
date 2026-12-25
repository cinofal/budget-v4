import { describe, it, expect } from 'vitest';
import { dec, ownedQty, portfolio, summary } from '../src/domain/invest';
import type { InvestmentTx } from '../src/db/schema';

let n = 0;
const tx = (kind: InvestmentTx['kind'], code: string, qty: number, amount: number, date: string, instrument = 'Saham'): InvestmentTx =>
  ({ id: 'i' + ++n, kind, instrument, code, platform: '', qty, amount, date, ts: n });

describe('investasi', () => {
  const list = [
    tx('Beli', 'bbca', 5, 4_400_000, '2026-11-25'),
    tx('Beli', 'BBCA', 5, 4_600_000, '2026-11-26'),
    tx('Jual', 'BBCA', 4, 4_000_000, '2026-12-01'),       // modal rata-rata 900.000/lot
    tx('Dividen', 'BBCA', 0, 180_000, '2026-12-02'),
    tx('Beli', 'EMAS', 5, 6_000_000, '2026-11-28', 'Emas'),
  ];
  it('modal rata-rata, untung terjual, dividen', () => {
    const h = portfolio(list).find(x => x.code === 'BBCA')!;
    expect(h.qty).toBe(6);
    expect(h.cost).toBe(5_400_000);
    expect(h.real).toBe(400_000);
    expect(h.div).toBe(180_000);
  });
  it('ringkasan: saham per lot x100 x harga, tanpa harga pakai modal', () => {
    const s = summary(portfolio(list), { BBCA: 9_250 });
    expect(s.value).toBe(6 * 100 * 9_250 + 6_000_000);
    expect(s.cost).toBe(11_400_000);
    expect(s.pl).toBe(150_000);
    expect(s.missing).toBe(1);
    expect(s.div).toBe(180_000);
    expect(s.real).toBe(400_000);
  });
  it('aset yang sudah terjual habis tidak dihitung di nilai', () => {
    const s = summary(portfolio([tx('Beli', 'X', 1, 100, '2026-01-01'), tx('Jual', 'X', 1, 150, '2026-01-02')]), {});
    expect(s.value).toBe(0);
    expect(s.real).toBe(50);
  });
  it('jumlah dimiliki, abaikan transaksi yang sedang diubah', () => {
    expect(ownedQty(list, 'bbca')).toBe(6);
    expect(ownedQty(list, 'BBCA', list[2].id)).toBe(10);
  });
  it('angka desimal format Indonesia', () => {
    expect(dec('1.250,5')).toBe(1250.5);
    expect(dec('5')).toBe(5);
    expect(dec('')).toBe(0);
  });
});
