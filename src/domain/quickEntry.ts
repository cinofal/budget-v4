// Ketik cepat: "makan siang 25rb qris" -> transaksi. Dipindah dari v3 (parseQuick, PAYK, BANKS, iconKey).

const BANKS = ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI', 'Bank Jago', 'SeaBank', 'blu', 'CIMB Niaga', 'Permata', 'BTN', 'Danamon'];

const PAYK: [RegExp, string][] = [
  [/\bqris\b/, 'QRIS'], [/\b(tunai|cash|cas)\b/, 'Tunai'],
  [/\b(tf|transfer|bca|bri|bni|mandiri|bsi|jago|seabank|blu)\b/, 'Transfer bank'],
  [/\bgopay\b/, 'GoPay'], [/\bovo\b/, 'OVO'], [/\bdana\b/, 'DANA'], [/\b(shopeepay|spay)\b/, 'ShopeePay'],
  [/\bdebit\b/, 'Kartu debit'], [/\b(kartu kredit|cc)\b/, 'Kartu kredit'], [/\b(paylater|spaylater|kredivo|akulaku)\b/, 'Paylater'],
];

/** Kunci ikon dari nama pos/catatan; juga dipakai untuk menebak kategori. */
export const iconKey = (s: string): string => {
  const n = (s || '').toLowerCase();
  return /^bank$|admin bank|rekening/.test(n) ? 'bank' : /kos|sewa|rumah|kontrak/.test(n) ? 'home' : /motor|mobil|sepeda/.test(n) ? 'bus' : /\bhp\b|laptop|gadget/.test(n) ? 'wifi'
    : /listrik|pln|token/.test(n) ? 'bolt' : /makan|minum|warteg|food|sarapan|nasi|belanja dapur|sayur/.test(n) ? 'bowl'
    : /transport|bensin|ojek|ojol|grab|gojek|maxim|taksi|angkot|bus|krl|mrt|tol|parkir/.test(n) ? 'bus'
    : /internet|pulsa|wifi|kuota/.test(n) ? 'wifi' : /harian|sabun|mandi|toilet/.test(n) ? 'drop'
    : /laundry|cuci|baju|pakaian/.test(n) ? 'shirt' : /hiburan|jajan|nongkrong|kopi|nonton|snack|boba/.test(n) ? 'cup'
    : /cicilan|kredit|paylater|utang|hutang/.test(n) ? 'card' : /gym|olahraga|hobi|lari/.test(n) ? 'fit'
    : /darurat|tabung/.test(n) ? 'shield' : /invest|saham|reksa|emas/.test(n) ? 'chart'
    : /gaji|pemasukan|bonus|thr|saldo/.test(n) ? 'wallet' : 'dots';
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface QuickCtx { categories: { name: string }[]; accounts: { id: string; name: string }[]; lastPay: string }
export interface Quick { type: 'in' | 'out'; amount: number; categoryName: string; payMethod: string; note: string; accountId?: string }

export function parseQuick(input: string, ctx: QuickCtx): Quick {
  let t = ' ' + input.toLowerCase() + ' ', amount = 0, pay: string | null = null, type: 'in' | 'out' = 'out';
  const acHit = ctx.accounts.find(a => a.name.length > 1 && t.includes(' ' + a.name.toLowerCase() + ' '));

  const m = [...t.matchAll(/(\d+(?:[.,]\d+)*)\s*(rb|ribu|k|jt|juta)?(?=\s|$)/g)].pop();
  if (m) {
    const u = m[2] || '';
    const n = u ? Number(m[1].replace(',', '.')) : Number(m[1].replace(/[.,]/g, ''));
    amount = Math.round(n * (/^(rb|ribu|k)$/.test(u) ? 1e3 : /^(jt|juta)$/.test(u) ? 1e6 : 1));
    t = t.replace(m[0], ' ');
  }

  const banks: string[] = [];
  for (const n of [...ctx.accounts.map(a => a.name), ...BANKS]) if (!banks.some(x => x.toLowerCase() === n.toLowerCase())) banks.push(n);
  const bn = banks.find(n => new RegExp('(^|\\s)' + esc(n.toLowerCase()) + '(?=\\s)').test(t));
  if (!bn && /\bjago\b/.test(t)) { pay = 'Transfer Bank Jago'; t = t.replace(/\bjago\b/, ' ').replace(/\b(tf|transfer)\b/, ' '); }
  if (bn) { pay = 'Transfer ' + bn; t = t.replace(' ' + bn.toLowerCase() + ' ', ' ').replace(/\b(tf|transfer)\b/, ' '); }
  if (!pay) for (const [re, p] of PAYK) if (re.test(t)) { pay = p; t = t.replace(re, ' '); break; }

  if (/\b(gaji|bonus|thr|terima|dapat|masuk)\b/.test(t)) type = 'in';
  const note = t.replace(/\s+/g, ' ').trim();

  let categoryName: string;
  if (type === 'in') categoryName = /gaji/.test(note) ? 'Gaji' : 'Pemasukan lain';
  else {
    const k = iconKey(note);
    const hit = ctx.categories.find(r => note.split(' ').some(w => w.length > 2 && r.name.toLowerCase().includes(w)))
      || (k !== 'dots' && ctx.categories.find(r => iconKey(r.name) === k));
    categoryName = hit ? hit.name : 'Lainnya';
  }

  let accountId = acHit?.id;
  if (pay && /^Transfer /.test(pay) && pay !== 'Transfer bank' && ctx.accounts.length) {
    accountId = ctx.accounts.find(a => a.name.toLowerCase() === pay!.slice(9).toLowerCase())?.id ?? '';
  }
  return {
    type, amount, categoryName, payMethod: pay || ctx.lastPay,
    note: note ? note[0].toUpperCase() + note.slice(1) : '',
    ...(accountId !== undefined ? { accountId } : {}),
  };
}
