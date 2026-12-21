import { useState } from 'preact/hooks';
import { db } from '../db';
import { applySuggestion, setPlanValue, setSetting } from '../db/budget';
import type { Category } from '../db/schema';
import { GROUPS, plan as calcPlan, planValue, type PlanKey } from '../domain/budget';
import { parseAmt, rp } from '../domain/money';
import { AmountInput, CatIcon, Chips, Field } from '../ui/kit';
import { useCats, useIncome, useSettings } from '../ui/data';

const GC: Record<string, string> = { Kebutuhan: 'var(--kb)', Keinginan: 'var(--kn)', Tabungan: 'var(--tb)' };
const PLANS: [PlanKey, string][] = [['now', 'Rencana sekarang'], ['later', 'Rencana nanti']];

/** Belum ada anggaran: isi gaji -> saran 50/30/20, atau isi sendiri. */
function Setup() {
  const [g, setG] = useState(''), [err, setErr] = useState('');
  const go = async (salary: number) => {
    if (salary < 0) return;
    await applySuggestion(db, salary);
  };
  return (
    <section class="card">
      <b>Atur anggaranmu dulu</b>
      <p class="mut">Isi gaji bersih per bulan, aplikasi menyusun saran pos anggaran yang bisa kamu ubah.</p>
      <Field label="Gaji bersih per bulan" error={err}>
        <input inputMode="decimal" value={g} aria-invalid={!!err} placeholder="mis. 7500000 atau 7,5jt" onInput={e => { setG(e.currentTarget.value); setErr(''); }} />
        {parseAmt(g) > 0 && <span class="mut">= {rp(parseAmt(g))}</span>}
      </Field>
      <div class="qa">
        <button class="btn g" style="background:var(--soft)" onClick={() => go(0)}>Isi sendiri</button>
        <button class="btn" onClick={() => (parseAmt(g) > 0 ? go(parseAmt(g)) : setErr('Isi gaji bersihnya dulu, atau pilih Isi sendiri.'))}>Susun saran</button>
      </div>
    </section>
  );
}

export function Anggaran({ openPos }: { openPos: (pos: Partial<Category>, plan: PlanKey) => void }) {
  const cats = useCats(), inc = useIncome(), st = useSettings();
  const [view, setView] = useState<PlanKey | null>(null);
  const ep = view || st.plan;
  const P = calcPlan(inc, cats, ep);

  if (!cats.length && !inc.length) return <><h1>Anggaran</h1><Setup /></>;

  return (
    <>
      <h1>Anggaran</h1>
      <div style="margin-bottom:12px"><Chips label="Rencana" value={PLANS.find(p => p[0] === ep)![1]} options={PLANS.map(p => p[1])} onChange={l => setView(PLANS.find(p => p[1] === l)![0])} /></div>
      {ep !== st.plan && (
        <div class="note"><span class="sp">Rencana ini belum dipakai untuk Beranda & Rekap.</span>
          <button class="btn" style="min-height:40px" onClick={() => setSetting(db, 'planActive', ep)}>Pakai</button></div>
      )}

      <section class="card">
        <div class="kv">
          <span class="mut">Penerimaan bersih</span><b>{rp(P.income)}</b>
          <span class="mut">Dialokasikan</span><b>{rp(P.alloc)}</b>
          <span class="mut">Belum dialokasikan</span><b style={{ color: P.buffer < 0 ? 'var(--red)' : 'var(--tb)' }}>{rp(P.buffer)}</b>
        </div>
        <div class="alloc">{GROUPS.map(k => <i style={{ width: P.income ? Math.min(100, (P.g[k] / P.income) * 100) + '%' : 0, background: GC[k] }} />)}</div>
      </section>

      <section class="card" style="margin-top:14px">
        <div class="setrow">
          <span class="sp"><b>Gajian tiap tanggal</b><br /><small class="mut">Periode anggaran mulai tanggal ini. Kosongkan kalau tanggal 1.</small></span>
          <input inputMode="numeric" maxLength={2} aria-label="Tanggal gajian" placeholder="1" value={st.payday > 1 ? st.payday : ''} key={st.payday}
            onBlur={e => { const v = parseInt(e.currentTarget.value, 10); setSetting(db, 'payday', v >= 2 && v <= 31 ? v : 1); }} />
        </div>
        <div class="setrow">
          <span class="sp"><b>Peringatan saat terpakai</b><br /><small class="mut">Muncul di Beranda kalau pos hampir habis (50–100%).</small></span>
          <input inputMode="numeric" maxLength={3} aria-label="Batas peringatan persen" value={st.warnPct} key={st.warnPct}
            onBlur={e => { const v = parseInt(e.currentTarget.value, 10); setSetting(db, 'warnPct', v >= 50 && v <= 100 ? v : 90); }} />
        </div>
      </section>

      <div class="sh"><b>Pemasukan</b><span>per bulan</span></div>
      <div class="list">
        {inc.map(r => (
          <div class="pos">
            <CatIcon name="gaji" group={r.isDeduction ? 'x' : 'in'} />
            <span class="nm" style="padding:0">{r.name}</span>
            <AmountInput label={r.name} value={planValue(r, ep)} onCommit={v => setPlanValue(db, 'incomeLines', r.id, ep, v)} />
          </div>
        ))}
      </div>

      {GROUPS.map(g => {
        const rows = cats.filter(c => c.group === g);
        return (
          <>
            <div class="sh"><b><span class="dot" style={{ background: GC[g] }} />{g}</b><span>{rp(P.g[g])}{P.income ? ` · ${Math.round((P.g[g] / P.income) * 100)}%` : ''}</span></div>
            <div class="list">
              {rows.map(c => (
                <div class="pos">
                  <CatIcon name={c.name} group={g} />
                  <button class="nm" onClick={() => openPos(c, ep)}>{c.name}</button>
                  <AmountInput label={'Anggaran ' + c.name} value={planValue(c, ep)} onCommit={v => setPlanValue(db, 'categories', c.id, ep, v)} />
                </div>
              ))}
              <button class="addpos" onClick={() => openPos({ group: g }, ep)}>+ Tambah pos {g.toLowerCase()}</button>
            </div>
          </>
        );
      })}
    </>
  );
}
