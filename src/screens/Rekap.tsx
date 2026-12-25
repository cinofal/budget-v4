import { catMeta, catRows, monthLabel, monthTx, payRows, portions, PATOK, totals } from '../domain/budget';
import { rp } from '../domain/money';
import { CatIcon, Meter, MonthBar } from '../ui/kit';
import { useAllTx, useCats, useSettings } from '../ui/data';

const GC: Record<string, string> = { Kebutuhan: 'var(--kb)', Keinginan: 'var(--kn)', Tabungan: 'var(--tb)' };
const pct = (v: number) => Math.round(v * 100) + '%';

export function Rekap({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  const all = useAllTx(), cats = useCats(), st = useSettings();
  const list = monthTx(all, month, st.payday);
  const T = totals(list), por = portions(list, cats), rows = catRows(list, cats, st.plan), pays = payRows(list);
  const top = rows.filter(r => r.used > 0).slice(0, 5);

  return (
    <>
      <MonthBar title="Rekap" month={month} setMonth={setMonth} />
      <section class="card"><div class="stats3">
        <div><small class="mut">Masuk</small><b class="in">{rp(T.i)}</b></div>
        <div><small class="mut">Keluar</small><b>{rp(T.o)}</b></div>
        <div><small class="mut">Selisih</small><b>{rp(T.i - T.o)}</b></div>
      </div></section>

      <div class="sh"><b>Porsi 50/30/20</b><span>dari pemasukan</span></div>
      <section class="card">
        {!por ? <p class="mut m0"><b style="color:var(--ink)">Belum ada pemasukan bulan ini.</b><br />Porsi dihitung dari gaji yang diterima. Catat gaji lewat tombol + → Masuk → Gaji.</p>
          : por.map(x => (
            <div class="grp">
              <div class="lbl"><b>{x.group}{x.group === 'Tabungan' ? ' + sisa' : ''}</b>
                <span><b>{pct(x.share)}</b> <span class={'pill ' + (x.ok ? 'ok' : 'no')}>{x.group === 'Tabungan' ? 'min' : 'maks'} {pct(PATOK[x.group])}</span></span></div>
              <Meter ratio={x.share} color={GC[x.group]} />
            </div>
          ))}
      </section>

      <div class="sh"><b>Per kategori</b><span>{top.length ? `${top.length} terbesar` : ''}</span></div>
      <div class="list">
        {!top.length && <p class="mut">Belum ada pengeluaran.</p>}
        {top.map(r => <CatLine r={r} />)}
        {rows.length > top.length && <a class="addpos" style="display:block;text-align:center;text-decoration:none" href="#kategori">Lihat semua {rows.length} kategori →</a>}
      </div>

      <div class="sh"><b>Per metode bayar</b></div>
      <section class="card">
        {!pays.length && <p class="mut m0">Belum ada pengeluaran.</p>}
        {pays.map(p => (
          <div class="grp">
            <div class="lbl"><b>{p.name}</b><span class="mut">{rp(p.amount)} · {pct(p.share)}</span></div>
            <Meter ratio={p.share} color="var(--ink)" />
          </div>
        ))}
      </section>
    </>
  );
}

function CatLine({ r }: { r: ReturnType<typeof catRows>[number] }) {
  return (
    <div class="tx" style="cursor:default">
      <CatIcon name={r.name} group={r.group} />
      <span class="sp"><b>{r.name}</b><small class="mut" style={r.budget && r.used > r.budget ? 'color:var(--red)' : ''}>{catMeta(r)}</small></span>
      <b class="amt">{rp(r.used)}</b>
    </div>
  );
}

export function SemuaKategori({ month }: { month: string }) {
  const all = useAllTx(), cats = useCats(), st = useSettings();
  const rows = catRows(monthTx(all, month, st.payday), cats, st.plan);
  return (
    <>
      <div class="top"><a class="iconbtn" href="#rekap" aria-label="Kembali ke Rekap">←</a><h1 class="m0">Semua kategori</h1></div>
      <p class="mut">{monthLabel(month)} · urut dari terbesar</p>
      <div class="list">
        {!rows.length && <p class="mut">Belum ada kategori.</p>}
        {rows.map(r => <CatLine r={r} />)}
      </div>
    </>
  );
}
