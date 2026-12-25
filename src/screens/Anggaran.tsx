import { useState } from 'preact/hooks';
import { db } from '../db';
import { normPayday } from '../domain/period';
import { applySuggestion, setPlanValue, setSetting } from '../db/budget';
import type { Category } from '../db/schema';
import { GROUPS, plan as calcPlan, planValue, type PlanKey } from '../domain/budget';
import { parseAmt, rp } from '../domain/money';
import { AmountInput, CatIcon, Chips, Field } from '../ui/kit';
import { useAccounts, useCats, useIncome, useSettings } from '../ui/data';
import type { Account, IncomeLine } from '../db/schema';
import { split } from '../domain/accounts';
import { periodOf, today } from '../domain/period';
import { monthLabel } from '../domain/budget';
import { recordPayTransfers, undoPayTransfers } from '../db/accounts';
import { useLive } from '../ui/useLive';

export type OpenAcc = (a: (Account & { bal: number | null; isPay: boolean }) | 'setup') => void;

/** Rekening & pembagian gaji (Figma 03/03c/03d). */
function Rekening({ cats, inc, ep, openAcc }: { cats: Category[]; inc: IncomeLine[]; ep: PlanKey; openAcc: OpenAcc }) {
  const acc = useAccounts(), st = useSettings();
  const per = periodOf(today(), st.payday), tag = 'gaji-' + per;
  const done = useLive(() => db.transfers.where('tag').equals(tag).count(), [tag], 0);
  if (!acc.length) return (
    <>
      <div class="sh"><b>Rekening</b></div>
      <section class="card">
        <div class="row" style="align-items:flex-start"><CatIcon name="bank" group="x" />
          <span class="sp"><b>Gaji dibagi ke beberapa rekening?</b><br /><small class="mut">Mis. satu rekening untuk kebutuhan, satu untuk dana darurat, satu untuk investasi. Aplikasi menghitung berapa yang ditransfer ke tiap rekening saat gajian.</small></span></div>
        <button class="btn wide" style="margin-top:12px" onClick={() => openAcc('setup')}>Atur rekening</button>
      </section>
    </>
  );
  const S = split(acc, cats, inc, ep, st.raw), payR = S.rows.find(r => r.id === S.pay)!, tr = S.rows.filter(r => r.id !== S.pay && r.v > 0);
  const names = (r: (typeof S.rows)[0]) => r.items.map(i => i.name).join(', ');
  return (
    <>
      <div class="sh"><b>Rekening</b><span>dibagi saat gajian</span></div>
      <div class="list">
        {S.rows.map(r => {
          const a = acc.find(x => x.id === r.id)!;
          return (
            <button class="pos" onClick={() => openAcc({ ...a, isPay: r.id === S.pay })}>
              <CatIcon name="bank" group="x" />
              <span class="sp" style="min-width:0"><span class="nm" style="padding:0">{r.name}</span><br />
                <small class="mut ell">{a.bal != null ? 'Saldo ' + rp(a.bal) + ' · ' : ''}{r.id === S.pay ? 'Gaji masuk · ' : ''}{names(r) || 'belum ada pos'}</small></span>
              <b>{rp(r.v)}</b>
            </button>
          );
        })}
        <button class="addpos" onClick={() => openAcc('setup')}>+ Tambah rekening</button>
      </div>
      <section class="card" style="margin-top:10px">
        <b>Saat gajian</b>
        {S.income <= 0 ? <p class="mut sm">Isi pemasukan di atas untuk menghitung transfer.</p> : <>
          <ol class="steps">
            {tr.map(r => <li><b>Transfer {rp(r.v)} ke {r.name}</b><span>{names(r)}</span></li>)}
            <li><b>Sisakan {rp(payR.v)} di {payR.name}</b><span>{names(payR) || 'tidak ada pos'}</span></li>
          </ol>
          {S.buffer < 0 && <p class="ferr sm">Alokasi melebihi penerimaan {rp(-S.buffer)}. Kurangi beberapa pos dulu.</p>}
          {tr.length > 0 && (done
            ? <div class="done" role="status"><span class="sp sm">✓ Transfer gajian {monthLabel(per)} sudah dicatat. Saldo rekening sudah diperbarui.</span><button class="btn g" onClick={() => undoPayTransfers(db, tag)}>Batalkan</button></div>
            : <><p class="mut sm">Sudah gajian dan transfer? Ketuk tombol ini supaya saldo tiap rekening ikut berpindah.</p>
              <button class="btn wide" onClick={() => recordPayTransfers(db, tag, S.pay, tr)}>Catat transfer gajian</button></>)}
        </>}
      </section>
    </>
  );
}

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
        <button class="btn g soft" onClick={() => go(0)}>Isi sendiri</button>
        <button class="btn" onClick={() => (parseAmt(g) > 0 ? go(parseAmt(g)) : setErr('Isi gaji bersihnya dulu, atau pilih Isi sendiri.'))}>Susun saran</button>
      </div>
    </section>
  );
}

export function Anggaran({ openPos, openAcc }: { openPos: (pos: Partial<Category>, plan: PlanKey) => void; openAcc: OpenAcc }) {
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
            onBlur={e => setSetting(db, 'payday', normPayday(e.currentTarget.value))} />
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
      <Rekening cats={cats} inc={inc} ep={ep} openAcc={openAcc} />
    </>
  );
}
