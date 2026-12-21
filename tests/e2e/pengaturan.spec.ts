import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const v3 = { app: 'budget-bulanan', ver: 3, inv: {}, mv: {}, prices: {}, tx: {} as Record<string, unknown>,
  budget: { phase: 'pg2', inc: [{ n: 'Gaji pokok', pg2: 7500000, pg3: 0 }], pos: [{ n: 'Makan', k: 'Kebutuhan', pg2: 1350000, pg3: 0 }] } };
for (let i = 1; i <= 6; i++) v3.tx['t' + i] = { t: 'out', amt: 10000 * i, cat: 'Makan', pay: 'QRIS', note: 'Makan ' + i, d: new Date().toISOString().slice(0, 10), ts: i };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(d => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('budget-bulanan-v3', d); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(v3));
});

test('cadangan, pulihkan, CSV, PIN, hapus semua', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Datamu belum pernah dicadangkan.')).toBeVisible(); // pengingat: 6 transaksi
  await page.getByRole('link', { name: 'Pengaturan' }).click();
  await expect(page.getByText('Belum pernah dicadangkan')).toBeVisible();

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Unduh file' }).click();
  const file = await (await dl).path();
  await expect(page.getByText('Dicadangkan hari ini')).toBeVisible();
  const csvDl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Unduh CSV' }).click();
  expect(readFileSync(await (await csvDl).path(), 'utf8')).toContain('Tanggal,Periode,Jenis,Kategori');

  // PIN
  await page.getByRole('button', { name: 'Aktifkan' }).click();
  for (const k of '1234') await page.getByRole('dialog').getByRole('button', { name: k, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  await expect(page.getByText('Ulangi PIN')).toBeVisible();
  for (const k of '1234') await page.getByRole('dialog').getByRole('button', { name: k, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  await expect(page.getByText('PIN aktif. Aplikasi terkunci saat dibuka.')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Budget Bulanan terkunci')).toBeVisible();
  for (const k of '9999') await page.getByRole('button', { name: k, exact: true }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByText(/PIN salah\. 4 kali lagi/)).toBeVisible();
  await page.screenshot({ path: 'test-results/08-pin-salah.png' });
  for (const k of '1234') await page.getByRole('button', { name: k, exact: true }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('heading', { name: 'Pengaturan' })).toBeVisible();
  await page.screenshot({ path: 'test-results/09-pengaturan.png', fullPage: true });

  // ditinggal ke latar belakang >= 60 detik -> terkunci lagi
  const away = (state: string, shift = 0) => page.evaluate(([st, ms]) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => st });
    if (ms) { const now = Date.now.bind(Date); Date.now = () => now() + (ms as number); }
    document.dispatchEvent(new Event('visibilitychange'));
  }, [state, shift] as const);
  await away('hidden'); await away('visible', 61000);
  await expect(page.getByText('Budget Bulanan terkunci')).toBeVisible();
  for (const k of '1234') await page.getByRole('button', { name: k, exact: true }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('heading', { name: 'Pengaturan' })).toBeVisible();

  // hapus semua -> onboarding; pulihkan dari file tadi
  await page.getByRole('button', { name: 'Hapus', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus semua' }).click();
  await expect(page.getByRole('heading', { name: 'Catat secepat kirim chat' })).toBeVisible();
  await page.reload(); // data v3 lama tidak boleh kembali
  await expect(page.getByRole('heading', { name: 'Catat secepat kirim chat' })).toBeVisible();
  await page.getByRole('button', { name: 'Lewati' }).click();
  await page.getByLabel('Pilih file cadangan').setInputFiles(file!);
  await expect(page.getByText('File berisi 6 transaksi')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Pulihkan' }).click();
  await expect(page.getByText('Data dipulihkan: 6 transaksi.')).toBeVisible();
  await expect(page.getByText('6 transaksi', { exact: true })).toBeVisible();
});
