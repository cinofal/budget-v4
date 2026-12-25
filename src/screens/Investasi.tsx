import { db } from '../db';
import type { InvestmentTx } from '../db/schema';
import { dec, holdingValue, isOpen, portfolio, priceUnit, qtyUnit, summary } from '../domain/invest';
import { rp } from '../domain/money';
import { HeroOrnament, Icon } from '../ui/kit';
import { useLive } from '../ui/useLive';

const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + rp(Math.abs(n));
const day = (d: string) => new Date(d + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
const qtyTxt = (q: number) => q.toLocaleString('id-ID', { maximumFractionDigits: 4 });
const InvIcon = ({ group = 'Tabungan' }: { group?: string }) => <span class={`ic g-${group}`}><Icon k="chart" /></span>;

/** Desain: Figma 04 Investasi / 04b kosong. */
export function Investasi({ openInv }: { openInv: (t: Partial<InvestmentTx>) => void }) {
  const txs = useLive(() => db.investmentTx.toArray(), [], []) || [];
  const prices = Object.fromEntries((useLive(() => db.prices.toArray(), [], []) || []).map(p => [p.code, p.price]));
  const hs = portfolio(txs), open = hs.filter(isOpen), s = summary(hs, prices);
  const hist = [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);

  return (
    <>
      <h1>Investasi</h1>
      <section class="hero">
        <HeroOrnament />
        <div>Nilai portofolio</div>
        <div class="big">{rp(s.value)}</div>
        <div class="sub">Untung/rugi belum terealisasi</div>
        <span class="chipw">{sign(s.pl)} ({s.plPct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%)</span>
        <div class="stats">
          <div><small>Modal</small><b>{rp(s.cost)}</b></div>
          <div><small>Dividen & kupon</small><b>{rp(s.div)}</b></div>
          {s.real !== 0 && <div><small>Untung terjual</small><b>{sign(s.real)}</b></div>}
        </div>
      </section>

      <div class="sh"><b>Aset</b><span>{open.length} aset</span></div>
      {!open.length ? <section class="empty"><b>Belum ada aset</b><p class="mut">Ketuk + di bawah untuk mencatat pembelian pertama: saham, reksa dana, emas, atau lainnya.</p></section> : (
        <section class="card list">
          {open.map(h => {
            const p = prices[h.code], v = holdingValue(h, p);
            return (
              <div class="hold">
                <div class="tx" style="cursor:default">
                  <InvIcon />
                  <span class="sp"><b>{h.code}</b><small class="mut">{qtyTxt(h.qty)} {qtyUnit(h.instrument)} · {p ? sign(v - h.cost) : 'harga belum diisi'}</small></span>
                  <b class="amt">{rp(v)}</b>
                </div>
                <label class="price"><span class="mut sm">Harga sekarang / {priceUnit(h.instrument)}</span>
                  <input inputMode="decimal" placeholder="Isi harga" aria-label={`Harga sekarang ${h.code}`} value={p ? p.toLocaleString('id-ID') : ''} key={p}
                    onBlur={e => { const v = dec(e.currentTarget.value); if (v !== (p || 0)) (v > 0 ? db.prices.put({ code: h.code, price: v }) : db.prices.delete(h.code)); }}
                    onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /></label>
              </div>
            );
          })}
          {s.missing > 0 && <p class="mut sm m0">{s.missing} aset belum diisi harganya, dihitung pakai modal.</p>}
        </section>
      )}

      {hist.length > 0 && <>
        <div class="sh"><b>Riwayat</b><span>{hist.length} transaksi</span></div>
        <section class="card list">
          {hist.map(t => (
            <button class="tx" onClick={() => openInv(t)}>
              <InvIcon group={t.kind === 'Beli' ? 'x' : 'in'} />
              <span class="sp"><b>{t.kind} {t.code}</b><small class="mut">{t.instrument}{t.qty ? ` · ${qtyTxt(t.qty)} ${qtyUnit(t.instrument)}` : ''}{t.platform ? ` · ${t.platform}` : ''} · {day(t.date)}</small></span>
              <b class={'amt' + (t.kind === 'Beli' ? '' : ' in')}>{t.kind === 'Beli' ? '−' : '+'}{rp(t.amount)}</b>
            </button>
          ))}
        </section>
      </>}
    </>
  );
}
