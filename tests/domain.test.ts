import { describe, it, expect } from 'vitest';
import { parseAmt, rp, num } from '../src/domain/money';
import { periodOf, periodRange } from '../src/domain/period';

describe('money', () => {
  it.each([
    ['25rb', 25000], ['7,5jt', 7500000], ['1.250.000', 1250000], ['2 juta', 2000000],
    ['makan siang 25rb qris', 25000], ['15k', 15000], ['abc', 0], ['', 0],
  ])('parseAmt(%s) = %i', (s, n) => expect(parseAmt(s)).toBe(n));
  it('rp', () => {
    expect(rp(7500000)).toBe('Rp7.500.000');
    expect(rp(-60000)).toBe('−Rp60.000');
  });
  it('num', () => expect(num('Rp7.500.000')).toBe(7500000));
});

describe('period', () => {
  it('gajian tgl 1 = bulan kalender', () => {
    expect(periodOf('2026-12-21', 1)).toBe('2026-12');
    expect(periodRange('2026-12', 1)).toEqual(['2026-12-01', '2026-12-31']);
  });
  it('gajian tgl 25: 25 Nov–24 Des = periode Desember', () => {
    expect(periodRange('2026-12', 25)).toEqual(['2026-11-25', '2026-12-24']);
    expect(periodOf('2026-11-25', 25)).toBe('2026-12');
    expect(periodOf('2026-12-24', 25)).toBe('2026-12');
    expect(periodOf('2026-12-25', 25)).toBe('2027-01');
  });
  it('gajian tgl 31 di Februari jatuh ke akhir bulan', () => {
    expect(periodRange('2027-03', 31)).toEqual(['2027-02-28', '2027-03-30']);
  });
});
