import { useState } from 'preact/hooks';
import { db } from '../db';
import { getLastPay } from '../db/tx';
import { parseQuick, type Quick } from '../domain/quickEntry';

/** Ketik cepat: "makan siang 25rb qris" -> sheet Catat yang sudah terisi, tinggal cek lalu Simpan. */
export function QuickEntry({ onParsed }: { onParsed: (q: Quick) => void }) {
  const [text, setText] = useState('');
  const go = async (e: Event) => {
    e.preventDefault();
    const [categories, accounts, lastPay] = await Promise.all([db.categories.toArray(), db.accounts.toArray(), getLastPay(db)]);
    onParsed(parseQuick(text, { categories, accounts, lastPay }));
    setText('');
  };
  return (
    <form class="quick" onSubmit={go}>
      <input value={text} onInput={e => setText(e.currentTarget.value)} placeholder="Ketik cepat: makan siang 25rb qris" aria-label="Ketik cepat" enterKeyHint="go" />
      <button type="submit" aria-label="Catat dari ketik cepat">→</button>
    </form>
  );
}
