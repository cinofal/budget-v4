import Dexie, { type Table } from 'dexie';

// Skema v4, lihat docs/fase-2-spesifikasi.md. Semua uang = rupiah bulat, tanggal = 'YYYY-MM-DD'.
export type Group = 'Kebutuhan' | 'Keinginan' | 'Tabungan';

export interface Setting { key: string; value: unknown }
export interface Account {
  id: string; name: string; role: '' | 'darurat' | 'investasi'; adminFee: number; adminDay?: number; adminFrom?: string;
  balanceBase?: number; balanceAt?: number; // saldo yang disamakan dengan aplikasi bank, dan kapan (ms)
}
export interface IncomeLine { id: string; name: string; planNow: number; planLater: number; isDeduction: boolean; order: number }
export interface Category {
  id: string; name: string; group: Group; planNow: number; planLater: number;
  suggestShare?: number; // porsi saran dari gaji, pecahan (0.18 = 18%)
  accountId?: string; goalId?: string; order: number;
}
export interface Transaction {
  id: string; type: 'in' | 'out'; amount: number; categoryName: string; payMethod: string;
  note: string; date: string; accountId?: string; ts: number;
}
export interface Transfer {
  id: string; fromAccountId: string; toAccountId: string; amount: number; date: string;
  tag?: string; items: { name: string; amount: number }[]; ts: number;
}
export interface Goal {
  id: string; type: string; name: string; price: number; downPaymentPct: number; months: number;
  inflationPct: number; returnPct: number; savedStart: number; cuts: Record<string, number>; plan?: 'now' | 'later';
}
export interface InvestmentTx {
  id: string; kind: 'Beli' | 'Jual' | 'Dividen' | 'Kupon/bunga'; instrument: string; code: string;
  platform: string; qty: number; amount: number; date: string; accountId?: string; ts: number;
}
interface Price { code: string; price: number }

export class BudgetDB extends Dexie {
  settings!: Table<Setting, string>;
  accounts!: Table<Account, string>;
  incomeLines!: Table<IncomeLine, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Transaction, string>;
  transfers!: Table<Transfer, string>;
  goals!: Table<Goal, string>;
  investmentTx!: Table<InvestmentTx, string>;
  prices!: Table<Price, string>;

  constructor(name = 'budget-bulanan') {
    super(name);
    this.version(4).stores({
      settings: 'key',
      accounts: 'id',
      incomeLines: 'id, order',
      categories: 'id, group, order',
      transactions: 'id, date, type, categoryName, accountId',
      transfers: 'id, date, tag, fromAccountId, toAccountId',
      goals: 'id',
      investmentTx: 'id, date, code, accountId',
      prices: 'code',
    });
  }
}

export const DATA_TABLES = ['settings', 'accounts', 'incomeLines', 'categories', 'transactions', 'transfers', 'goals', 'investmentTx', 'prices'] as const;
