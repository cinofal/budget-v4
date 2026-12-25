import { BudgetDB } from './schema';
import { migrateFromLocalStorage, patchV3Accounts } from './migrate-v3';

export const db = new BudgetDB();

/** Dipanggil sekali saat aplikasi dibuka. */
export async function initDb() {
  // Minta browser tidak menghapus data saat memori penuh (terutama iOS).
  navigator.storage?.persist?.().catch(() => {});
  const r = await migrateFromLocalStorage(db);
  await patchV3Accounts(db);
  return r;
}
