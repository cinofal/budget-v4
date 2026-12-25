import { useState } from 'preact/hooks';
import { db } from '../db';
import type { Transaction } from '../db/schema';
import { GROUPS, groupOf, monthLabel, monthTx, plan, safeDaily, spentByGroup, totals, warnings, type PlanKey } from '../domain/budget';
import { rp } from '../domain/money';
import { normPayday, periodOf, today } from '../domain/period';
import { HeroOrnament, Meter, MonthBar, TxRow } from '../ui/kit';
import { shareBackup } from '../ui/backup';
import { daysSince } from '../db/backup';
import { setSetting } from '../db/budget';

/** Pengingat cadangan (sama dengan v3): >=5 transaksi, belum dicadangkan 7 hari, tidak ditutup dalam 24 jam terakhir. */
function BackupNote({ count, raw, toast }: { count: number; raw: Record<string, unknown>; toast: (t: string) => void }) {
  const d = daysSince(raw.lastBackupAt), dismissed = Number(raw.backupNoteDismissedAt) || 0;
  if (count < 5 || (d !== null && d < 7) || Date.now() - dismissed < 864e5) return null;
  return (
    <div class="bnote" role="status">
      <span class="sp">{d === null ? 'Datamu belum pernah dicadangkan.' : `Terakhir dicadangkan ${d} hari lalu.`} Simpan ke Drive supaya aman.</span>
      <button class="btn" onClick={() => shareBackup(toast)}>Cadangkan</button>
      <button class="x" aria-label="Nanti saja" onClick={() => setSetting(db, 'backupNoteDismissedAt', Date.now())}>×</button>
    </div>
  );
}
import { QuickEntry } from '../ui/QuickEntry';
import { useAccounts } from '../ui/data';
import { roles } from '../domain/accounts';
import { useEmergency, type OpenAcc } from './Anggaran';
import { useLive } from '../ui/useLive';
import type { Quick } from '../domain/quickEntry';

const GC: Record<string, string> = { Kebutuhan: 'var(--kb)', Keinginan: 'var(--kn)', Tabungan: 'var(--tb)' };

export function Beranda({ openTx, openAcc, month, setMonth, toast }: { openTx: (d: Partial<Transaction> | Quick) => void; openAcc: OpenAcc; month: string; setMonth: (m: string) => void; toast: (t: string) => void }) {
  const acc = useAccounts(), E = useEmergency();
  const all = useLive(() => db.transactions.toArray(), [], []);
  const cats = useLive(() => db.categories.orderBy('order').toArray(), [], []);
  const inc = useLive(() => db.incomeLines.orderBy('order').toArray(), [], []);
  const st = useLive(async () => Object.fromEntries((await db.settings.toArray()).map(s => [s.key, s.value])), [], {} as Record<string, unknown>);
  const payday = normPayday(st?.payday);
  const p = (st?.planActive as PlanKey) || 'now';
  const cur = periodOf(today(), payday);
  const [showAll, setShowAll] = useState(false);
  const owe = month === cur ? E.u?.owe || 0 : 0;

  const list = monthTx(all || [], month, payday);
  const T = totals(list), P = plan(inc || [], cats || [], p), G = spentByGroup(list, cats || []);
  const W = P.alloc ? warnings(list, cats || [], p, Number(st?.warnPct) || 90) : [];
  const sisa = P.alloc - T.o, fr = P.alloc ? Math.min(1, T.o / P.alloc) : 0;
  const daily = month === cur && P.alloc ? safeDaily(list, cats || [], p, month, payday) : null;
  const shown = showAll ? list : list.slice(0, 20);

  return (
    <>
      <MonthBar month={month} setMonth={setMonth} />
      <BackupNote count={(all || []).length} raw={st || {}} toast={toast} />

      <section class="hero">
        <HeroOrnament />
        {P.alloc ? (
          <>
            <div>Sisa anggaran {month === cur ? (payday > 1 ? 'periode ini' : 'bulan ini') : monthLabel(month)}</div>
            <div class="big" style={sisa < 0 ? 'color:#ffc4bb' : ''}>{rp(sisa)}</div>
            <div class="bar" role="img" aria-label={`Terpakai ${Math.round(fr * 100)}%`}><i style={{ width: fr * 100 + '%' }} /></div>
            <div class="sub">terpakai {rp(T.o)} dari {rp(P.alloc)}</div>
            {daily && <div class="chipw">{daily.exhausted ? 'Anggaran kebutuhan & keinginan sudah habis' : <>Aman dipakai <b>{rp(daily.perDay)}</b>/hari · {daily.daysLeft} hari lagi</>}</div>}
          </>
        ) : (
          <>
            <b>Atur anggaranmu dulu</b>
            <div class="sub">Isi gaji bersih di menu Anggaran, aplikasi menyusun saran 50/30/20.</div>
          </>
        )}
        <div class="stats">
          {[['Masuk', T.i], ['Keluar', T.o], ['Selisih', T.i - T.o]].map(([l, v]) => <div><small>{l}</small><b>{rp(v as number)}</b></div>)}
        </div>
      </section>

      {acc.length > 0 && <>
        <div class="sh"><b>Saldo rekening</b><span>{acc.some(a => a.bal != null) ? 'total ' + rp(acc.reduce((s, a) => s + (a.bal || 0), 0)) : ''}</span></div>
        <div class="accs">
          {acc.map(a => (
            <button onClick={() => openAcc({ ...a, isPay: a.id === roles(acc, st || {}).pay })} aria-label={`Rekening ${a.name}, ${a.bal == null ? 'saldo belum diisi' : 'saldo ' + rp(a.bal)}`}>
              <small>{a.name}</small>{a.bal == null ? <b class="fill">Isi saldo</b> : <b style={a.bal < 0 ? 'color:var(--red)' : ''}>{rp(a.bal)}</b>}
            </button>
          ))}
        </div>
      </>}

      <div class="qa">
        <button class="btn g" onClick={() => openTx({ type: 'out' })}>↓ Pengeluaran</button>
        <button class="btn g" onClick={() => openTx({ type: 'in', categoryName: 'Gaji' })}>↑ Pemasukan</button>
      </div>
      <QuickEntry onParsed={openTx} />

      {(W.length > 0 || owe > 0) && <>
        <div class="sh"><b>Peringatan</b><span>{W.length + (owe > 0 ? 1 : 0)}</span></div>
        {owe > 0 && (
          <button class="warn wide" onClick={() => openTx({ type: 'out', amount: owe, categoryName: E.pos?.name, note: 'Isi ulang dana darurat', accountId: E.pay?.id })}>
            <span class="lv r">!</span>
            <span class="sp" style="text-align:left"><b style="color:var(--red)">Dana darurat terpakai {rp(owe)}</b><br /><small class="mut">Ketuk untuk isi ulang ke {E.a!.name}</small></span>
          </button>
        )}
        {W.map(w => (
          <a class="warn" href="#anggaran">
            <span class={'lv ' + w.level}>!</span>
            <span class="sp"><b style={w.level === 'r' ? 'color:var(--red)' : ''}>{w.title}</b><br /><small class="mut">{w.sub}</small></span>
          </a>
        ))}
      </>}

      {P.alloc > 0 && <>
        <div class="sh"><b>Per kelompok</b><a href="#rekap">Rekap →</a></div>
        <section class="card">
          {GROUPS.map(g => (
            <div class="grp">
              <div class="lbl"><b>{g}</b><span class="mut">{rp(G[g])} / {rp(P.g[g])}</span></div>
              <Meter ratio={P.g[g] ? G[g] / P.g[g] : 0} color={GC[g]} />
            </div>
          ))}
        </section>
      </>}

      <div class="sh"><b>Transaksi</b><span>{list.length} transaksi</span></div>
      <section class="card" style="padding:4px 14px">
        {!list.length && <div class="empty"><b>Belum ada transaksi {month === cur ? 'bulan ini' : 'di bulan ini'}</b><p class="mut">Ketuk + di bawah, atau ketik cepat seperti “makan siang 25rb qris”.</p></div>}
        {shown.map(t => <TxRow t={t} group={groupOf(cats || [], t.categoryName)} onClick={() => openTx(t)} />)}
        {list.length > shown.length && <button class="btn g" style="width:100%;margin:8px 0" onClick={() => setShowAll(true)}>Tampilkan semua {list.length}</button>}
      </section>
    </>
  );
}
