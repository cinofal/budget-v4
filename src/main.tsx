import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './styles/tokens.css';
import './styles/ui.css';
import { db, initDb } from './db';
import type { Category, InvestmentTx, Transaction } from './db/schema';
import { wipeAll } from './db/backup';
import { getPin, type PinCfg } from './db/pin';
import type { PlanKey } from './domain/budget';
import { periodOf, today } from './domain/period';
import { Anggaran } from './screens/Anggaran';
import { Beranda } from './screens/Beranda';
import { Lock } from './screens/Lock';
import { Tutorial, Welcome } from './screens/Onboarding';
import { Investasi } from './screens/Investasi';
import { Pengaturan } from './screens/Pengaturan';
import { Rekap, SemuaKategori } from './screens/Rekap';
import { PosSheet } from './sheets/PosSheet';
import { InvSheet } from './sheets/InvSheet';
import { TxSheet } from './sheets/TxSheet';
import { AccSetupSheet, AccSheet } from './sheets/AccSheets';
import type { OpenAcc, OpenGoal } from './screens/Anggaran';
import { GoalNewSheet, GoalSheet } from './sheets/GoalSheets';
import { applyAdmin } from './db/accounts';
import { useSettings } from './ui/data';
import { NavBar } from './ui/kit';
import { Toast, type ToastMsg } from './ui/Toast';

let seq = 0;
const route = () => location.hash.slice(1) || 'beranda';
type Mode = 'loading' | 'error' | 'tutorial' | 'welcome' | 'app';

/** Pengguna baru = belum pernah lewat onboarding dan belum punya data apa pun. */
async function needsOnboarding() {
  if ((await db.settings.get('tutorialDone'))?.value) return false;
  return !(await db.categories.count()) && !(await db.transactions.count());
}

function App() {
  const [mode, setMode] = useState<Mode>('loading');
  const [lock, setLock] = useState<PinCfg | null>(null);
  const [tab, setTab] = useState(route());
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [tx, setTx] = useState<Partial<Transaction> | null>(null);
  const [inv, setInv] = useState<Partial<InvestmentTx> | null>(null);
  const [goal, setGoal] = useState<Parameters<OpenGoal>[0] | null>(null);
  const [acc, setAcc] = useState<Parameters<OpenAcc>[0] | null>(null);
  const [pos, setPos] = useState<{ pos: Partial<Category>; plan: PlanKey } | null>(null);
  const st = useSettings();
  const [picked, setMonth] = useState<string | null>(null);
  const month = picked || periodOf(today(), st.payday); // default = periode berjalan menurut tanggal gajian
  const say = (text: string, undo?: () => unknown) => setToast({ id: ++seq, text, undo });
  const done = (text: string, undo?: () => unknown) => { setTx(null); setPos(null); setInv(null); setAcc(null); setGoal(null); say(text, undo); };
  const startOnboarding = () => { setLock(null); setMode('tutorial'); location.hash = ''; };

  useEffect(() => {
    const on = () => setTab(route());
    addEventListener('hashchange', on);
    (async () => {
      const r = await initDb();
      const adm = await applyAdmin(db);
      if (r) say(`Data lama dipindahkan: ${r.transactions} transaksi.`);
      else if (adm) say(`${adm} biaya admin bank dicatat otomatis.`);
      setLock(await getPin(db));
      setMode((await needsOnboarding()) ? 'tutorial' : 'app');
    })().catch(() => setMode('error'));
    // Kunci lagi kalau aplikasi di latar belakang >= 60 detik (sama dengan v3).
    let hiddenAt = 0;
    const vis = async () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt >= 60000) setLock(await getPin(db));
    };
    document.addEventListener('visibilitychange', vis);
    return () => { removeEventListener('hashchange', on); document.removeEventListener('visibilitychange', vis); };
  }, []);

  if (mode === 'loading') return null;
  if (mode === 'error') return <main class="wrap"><h1>Budget Bulanan</h1><p class="ferr">Data tidak terbaca. Data lama tetap aman di HP ini.</p></main>;
  if (lock) return <Lock cfg={lock} onUnlock={() => setLock(null)} onWipe={() => wipeAll(db).then(startOnboarding)} />;
  if (mode === 'tutorial') return <Tutorial onEnd={() => setMode('welcome')} />;
  if (mode === 'welcome') return <><Welcome toast={say} onDone={go => { setMode('app'); location.hash = go; }} /><Toast msg={toast} onClose={() => setToast(null)} /></>;
  if (tab === 'tutorial') return <Tutorial onEnd={() => (location.hash = 'pengaturan')} />;

  return (
    <>
      <main class="wrap">
        {tab === 'rekap' ? <Rekap month={month} setMonth={setMonth} />
          : tab === 'kategori' ? <SemuaKategori month={month} />
          : tab === 'anggaran' ? <Anggaran openPos={(p, plan) => setPos({ pos: p, plan })} openAcc={setAcc} openGoal={setGoal} />
          : tab === 'pengaturan' ? <Pengaturan toast={say} onWiped={startOnboarding} />
          : tab === 'investasi' ? <Investasi openInv={setInv} />
          : <Beranda openTx={setTx} openAcc={setAcc} month={month} setMonth={setMonth} toast={say} />}
      </main>
      {tab !== 'pengaturan' && <NavBar active={tab === 'kategori' ? 'rekap' : tab} onPlus={() => (tab === 'investasi' ? setInv({}) : setTx({ type: 'out' }))} />}
      {tx && <TxSheet key={tx.id || JSON.stringify(tx)} initial={tx} onClose={() => setTx(null)} onDone={done} />}
      {inv && <InvSheet key={inv.id || 'new'} initial={inv} onClose={() => setInv(null)} onDone={done} />}
      {pos && <PosSheet key={pos.pos.id || 'new'} pos={pos.pos} plan={pos.plan} onClose={() => setPos(null)} onDone={done} />}
      {goal === 'new' && <GoalNewSheet plan={st.plan} onClose={() => setGoal(null)} onDone={done} />}
      {goal && goal !== 'new' && <GoalSheet key={goal.g.id} v={goal} onClose={() => setGoal(null)} onDone={done} />}
      {acc === 'setup' && <AccSetupSheet onClose={() => setAcc(null)} onDone={done} />}
      {acc && acc !== 'setup' && <AccSheet key={acc.id} acc={acc} bal={acc.bal} isPay={acc.isPay} onClose={() => setAcc(null)} onDone={done} />}
      <Toast msg={toast} onClose={() => setToast(null)} />
    </>
  );
}

render(<App />, document.getElementById('app')!);
