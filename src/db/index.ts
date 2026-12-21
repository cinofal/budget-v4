import { BudgetDB } from './schema';
import { migrateFromLocalStorage } from './migrate-v3';

export const db = new BudgetDB();

/** Dipanggil sekali saat aplikasi dibuka. */
export async function initDb() {
  // Minta browser tidak menghapus data saat memori penuh (terutama iOS).
  navigator.storage?.persist?.().catch(() => {});
  return migrateFromLocalStorage(db);
}
