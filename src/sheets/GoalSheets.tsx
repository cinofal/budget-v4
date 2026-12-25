import { useState } from 'preact/hooks';
import { db } from '../db';
import { createGoal, deleteGoal, setGoalMonthly } from '../db/goals';
import type { Goal } from '../db/schema';
import { plan as calcPlan, type PlanKey } from '../domain/budget';
import { cutAmt, cutCands, dur, fundOf, GTYPES, monthAfter, monthsTo, needMonthly, scenario, targetAt, type Scenario } from '../domain/goals';
import { dec } from '../domain/invest';
import { parseAmt, rp } from '../domain/money';
import { Chips, Field, Sheet } from '../ui/kit';
import { useCats, useIncome } from '../ui/data';
import type { Done } from './TxSheet';

const DPS: [number, string][] = [[100, 'Tunai penuh'], [10, 'DP 10%'], [20, 'DP 20%'], [30, 'DP 30%']];
const SCS: [Scenario, string][] = [['none', 'Tanpa potong'], ['ideal', 'Ideal'], ['fast', 'Ngebut'], ['need', 'Sesuai target']];
const PH: Record<string, string> = { hp: 'mis. 8jt', motor: 'mis. 25jt', mobil: 'mis. 250jt', rumah: 'mis. 1,5m', sepeda: 'mis. 3jt', liburan: 'mis. 10jt', lain: 'mis. 5jt' };
const pct = (v: number) => String(v).replace('.', ',');

/** Target tabungan baru (Figma S16/S16b): hitung setoran dan dari mana dananya. */
export function GoalNewSheet({ plan: p, onClose, onDone }: { plan: PlanKey; onClose: () => void; onDone: Done }) {
  const cats = useCats(), inc = useIncome();
  const [type, setType] = useState('motor');
  const T = GTYPES.find(t => t[0] === type)!;
  const [name, setName] = useState('Motor'), [price, setPrice] = useState(''), [dp, setDp] = useState(T[3]);
  const [months, setMonths] = useState(String(T[5])), [saved, setSaved] = useState('');
  const [infl, setInfl] = useState(pct(T[2])), [ret, setRet] = useState(pct(T[4]));
  const [sc, setSc] = useState<Scenario>('need');
  const [err, setErr] = useState('');
  const pickType = (label: string) => {
    const t = GTYPES.find(x => x[1] === label)!;
    if (!name.trim() || GTYPES.some(x => x[1] === name)) setName(t[1]);
    setType(t[0]); setInfl(pct(t[2])); setDp(t[3]); setRet(pct(t[4])); setMonths(String(t[5])); setSc('need');
  };
  const g = { price: parseAmt(price), downPaymentPct: dp, inflationPct: dec(infl), returnPct: dec(ret) };
  const n = parseInt(months, 10) || 0, s0 = parseAmt(saved);
  const buffer = calcPlan(inc, cats, p).buffer, C = cutCands(cats, p);
  const need = needMonthly(g, s0, n), cuts = scenario(sc, need, C, buffer), F = fundOf(cuts, need, C, buffer), m = monthsTo(g, F.monthly, s0);
  const ok = m != null && (!n || m <= n);

  const save = async () => {
    try {
      await createGoal(db, { type, name, price: g.price, downPaymentPct: dp, months: n, inflationPct: g.inflationPct, returnPct: g.returnPct, savedStart: s0 }, cuts, F.monthly, p);
      onDone(`Target ${name.trim()} dibuat: nabung ${rp(F.monthly)}/bulan.`);
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Sheet title="Target tabungan baru" onClose={onClose}
      actions={<><button class="btn g" onClick={onClose}>Batal</button><button class="btn" onClick={save}>Simpan</button></>}>
      <Field label="Mau beli apa?" group><Chips label="Mau beli apa?" value={T[1]} options={GTYPES.map(t => t[1])} onChange={pickType} /></Field>
      <div class="pair">
        <Field label="Nama target"><input value={name} aria-invalid={!!err && !name.trim()} onInput={e => { setName(e.currentTarget.value); setErr(''); }} /></Field>
        <Field label="Harga sekarang"><input inputMode="decimal" value={price} placeholder={PH[type]} aria-invalid={!!err && !g.price} onInput={e => { setPrice(e.currentTarget.value); setErr(''); }} />{g.price > 0 && <span class="mut">= {rp(g.price)}</span>}</Field>
      </div>
      <Field label="Cara bayar" group><Chips label="Cara bayar" value={DPS.find(d => d[0] === dp)?.[1] || 'Tunai penuh'} options={DPS.map(d => d[1])} onChange={l => setDp(DPS.find(d => d[1] === l)![0])} /></Field>
      <div class="pair">
        <Field label="Tercapai dalam (bulan)"><input inputMode="numeric" maxLength={3} value={months} placeholder="kosong = secepatnya" onInput={e => setMonths(e.currentTarget.value)} /></Field>
        <Field label="Sudah terkumpul"><input inputMode="decimal" value={saved} placeholder="mis. 0" onInput={e => setSaved(e.currentTarget.value)} /></Field>
      </div>
      <div class="pair">
        <Field label="Kenaikan harga/tahun (%)"><input inputMode="decimal" value={infl} onInput={e => setInfl(e.currentTarget.value)} /></Field>
        <Field label="Hasil tabungan/tahun (%)"><input inputMode="decimal" value={ret} onInput={e => setRet(e.currentTarget.value)} /></Field>
      </div>
      <section class="calc" aria-live="polite">
        {!g.price ? <p class="mut sm m0">Isi harganya dulu untuk melihat hitungan.</p> : <>
          <div class="kv sm">
            <span class="mut">Perlu dikumpulkan{n ? ` (${monthAfter(n)})` : ''}</span><b>{rp(Math.round(targetAt(g, n)))}</b>
            {need > 0 && <><span class="mut">Perlu nabung per bulan</span><b>{rp(need)}</b></>}
            <span class="mut">Sisa anggaran belum dialokasikan</span><b>{rp(F.buf)}</b>
          </div>
          <Field label="Dana diambil dari" group><Chips label="Dana diambil dari" value={SCS.find(x => x[0] === sc)![1]} options={(need ? SCS : SCS.slice(0, 3)).map(x => x[1])} onChange={l => setSc(SCS.find(x => x[1] === l)![0])} /></Field>
          <div style="display:flex;gap:8px"><b class="f1">{rp(F.monthly)}/bulan</b><b style={{ color: ok ? 'var(--tb)' : 'var(--red)' }}>{dur(m)}</b></div>
          <p class="mut sm m0">
            {m != null && m > 0 ? `Perkiraan tercapai ${monthAfter(m)}. ` : ''}
            {F.bu ? `Sisa anggaran ${rp(F.bu)}` : ''}{F.bu && F.ct ? ' + ' : ''}
            {F.ct ? 'potong ' + C.filter(c => cuts[c.name]).map(c => `${c.name.split(' / ')[0]} ${rp(cutAmt(c, cuts[c.name]))}`).join(', ') : ''}
            {!F.monthly ? 'Belum ada dana yang disisihkan.' : ''}
          </p>
          {need > 0 && F.monthly < need && <p class="ferr sm m0">Kurang {rp(need - F.monthly)}/bulan untuk tercapai dalam {n} bulan. Perpanjang waktunya atau pilih Ngebut.</p>}
          {C.some(c => c.group === 'Kebutuhan' && cuts[c.name]) && <p class="sm m0" style="color:var(--kn)">Potongan makan maksimal 20% supaya gizi tetap cukup: masak sendiri lebih sering, bukan melewatkan makan.</p>}
        </>}
      </section>
      {err && <p class="ferr m0" role="alert">{err}</p>}
      <p class="mut sm m0">Kenaikan harga 3,5%/tahun = batas atas sasaran inflasi BI. Hasil 4%/tahun ≈ reksa dana pasar uang. HP dan sepeda biasanya tidak naik harga.</p>
    </Sheet>
  );
}

export interface GoalView { g: Goal; posName: string; monthly: number; saved: number; plan: PlanKey }

/** Detail target (Figma S17) + konfirmasi hapus (S18). */
export function GoalSheet({ v, onClose, onDone }: { v: GoalView; onClose: () => void; onDone: Done }) {
  const { g, posName, saved, plan: p } = v;
  const [mo, setMo] = useState(v.monthly ? v.monthly.toLocaleString('id-ID') : '');
  const [confirmDel, setConfirmDel] = useState(false);
  const monthly = parseAmt(mo), m = monthsTo(g, monthly, saved), cutTxt = Object.entries(g.cuts || {}).map(([n, a]) => `${n.split(' / ')[0]} ${rp(a)}`).join(', ');
  const save = async () => { await setGoalMonthly(db, g.id, p, monthly); onDone('Target disimpan.'); };
  const del = async () => onDone(`Target ${g.name} dihapus.`, await deleteGoal(db, g.id));

  if (confirmDel) return (
    <Sheet title={`Hapus target ${g.name}?`} onClose={() => setConfirmDel(false)}
      actions={<><button class="btn g" onClick={() => setConfirmDel(false)}>Batal</button><button class="btn r" onClick={del}>Hapus</button></>}>
      <p class="mut">Target dan pos “{posName}” dihapus.{cutTxt ? ` Potongan pos saat target dibuat (${cutTxt}) dikembalikan.` : ''} Transaksi lama tetap ada.</p>
    </Sheet>
  );
  return (
    <Sheet title={posName} onClose={onClose}
      actions={<><button class="btn r" onClick={() => setConfirmDel(true)}>Hapus</button><button class="btn g" onClick={onClose}>Batal</button><button class="btn" onClick={save}>Simpan</button></>}>
      <div class="kv">
        <span class="mut">Terkumpul</span><b>{rp(saved)} dari {rp(Math.round(targetAt(g, g.months || Math.max(0, m || 0))))}</b>
        <span class="mut">Harga sekarang</span><b>{rp(g.price)} · {(g.downPaymentPct || 100) >= 100 ? 'tunai penuh' : 'DP ' + g.downPaymentPct + '%'}</b>
        <span class="mut">Kenaikan harga / hasil</span><b>{pct(g.inflationPct)}% / {pct(g.returnPct)}%</b>
        <span class="mut">Perkiraan tercapai</span><b>{m != null && m > 0 ? `${monthAfter(m)} (${dur(m)})` : dur(m)}</b>
      </div>
      <Field label="Setoran per bulan"><input inputMode="decimal" value={mo} onInput={e => setMo(e.currentTarget.value)} /></Field>
      <p class="mut sm m0">Terkumpul dihitung dari pengeluaran pos “{posName}” dan transfer gajian.{cutTxt ? ` Potongan saat dibuat: ${cutTxt}.` : ''}</p>
    </Sheet>
  );
}
