import { test, expect } from '@playwright/test';

// Flow Figma "2 · Pemakaian harian": data v3 dipindah, ketik cepat -> sheet -> simpan -> urungkan, ubah -> hapus -> urungkan.
const d = new Date(), ymd = (x: Date) => x.toISOString().slice(0, 10);
const v3 = {
  app: 'budget-bulanan', ver: 3, prices: {}, inv: {}, mv: {},
  tx: { a: { t: 'in', amt: 7500000, cat: 'Gaji', pay: 'Transfer', note: 'Gaji bulan ini', d: ymd(new Date(d.getFullYear(), d.getMonth(), 1, 12)), ts: 1 },
        b: { t: 'out', amt: 250000, cat: 'Listrik', pay: 'QRIS', note: 'Token listrik', d: ymd(d), ts: 2 } },
  budget: { phase: 'pg2', inc: [{ n: 'Gaji pokok', pg2: 7500000, pg3: 0 }],
    pos: [{ n: 'Makan', k: 'Kebutuhan', pg2: 1350000, pg3: 0 }, { n: 'Listrik', k: 'Kebutuhan', pg2: 230000, pg3: 0 }, { n: 'Hiburan / jajan', k: 'Keinginan', pg2: 1130000, pg3: 0 }, { n: 'Dana darurat', k: 'Tabungan', pg2: 1130000, pg3: 0 }] },
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(data => { if (!localStorage.getItem('budget-bulanan-v3')) localStorage.setItem('budget-bulanan-v3', data); }, JSON.stringify(v3));
});

test('beranda, ketik cepat, simpan, urungkan, ubah, hapus', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Data lama dipindahkan: 2 transaksi.')).toBeVisible();
  await expect(page.getByText('Listrik lewat anggaran Rp20.000')).toBeVisible();
  await expect(page.locator('.hero .big')).toHaveText('Rp3.590.000');
  await page.screenshot({ path: 'test-results/01-beranda.png', fullPage: true });

  await page.getByRole('textbox', { name: 'Ketik cepat' }).fill('makan siang 25rb qris');
  await page.getByRole('textbox', { name: 'Ketik cepat' }).press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Catat transaksi' });
  await expect(sheet.getByText('= Rp25.000')).toBeVisible();
  await expect(sheet.getByRole('radio', { name: 'Makan', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet.getByRole('radio', { name: 'QRIS' })).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: 'test-results/02-sheet-catat.png' });
  await sheet.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Transaksi disimpan.')).toBeVisible();
  await expect(page.getByText('3 transaksi')).toBeVisible();
  await page.screenshot({ path: 'test-results/03-toast.png' });
  await page.getByRole('button', { name: 'Urungkan' }).click();
  await expect(page.getByText('2 transaksi')).toBeVisible();

  // jumlah kosong -> error, tidak tersimpan
  await page.getByRole('button', { name: 'Catat transaksi' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Isi jumlahnya dulu, lebih dari 0.')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Batal' }).click();

  await page.getByRole('button', { name: /Token listrik/ }).click();
  await page.getByRole('button', { name: 'Hapus transaksi' }).click();
  await page.getByRole('dialog', { name: 'Hapus transaksi?' }).getByRole('button', { name: 'Hapus' }).click();
  await expect(page.getByText('Transaksi dihapus.')).toBeVisible();
  await expect(page.getByText('1 transaksi')).toBeVisible();
  await page.getByRole('button', { name: 'Urungkan' }).click();
  await expect(page.getByText('2 transaksi')).toBeVisible();
});
