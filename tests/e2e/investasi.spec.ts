import { test, expect } from '@playwright/test';

// Flow Figma "5 · Investasi": 04b kosong -> S10b belum lengkap -> S10 -> 04c tersimpan -> S11 ubah -> S12 hapus -> 04d dihapus.
test('investasi: catat, harga, jual, ubah, hapus, urungkan', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lewati' }).click();
  await page.getByRole('button', { name: 'Isi sendiri' }).click();
  await page.getByRole('link', { name: 'Investasi' }).click();
  await expect(page.getByText('Belum ada aset')).toBeVisible();

  const dlg = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Catat transaksi' }).click();
  await expect(dlg.getByRole('heading', { name: 'Catat transaksi investasi' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg.getByText('Lengkapi kode, jumlah, nilai, dan tanggal.')).toBeVisible();
  await dlg.getByLabel('Kode / nama').fill('bbca');
  await dlg.getByLabel('Platform (opsional)').fill('Bibit');
  await dlg.getByLabel('Jumlah (lot)').fill('5');
  await dlg.getByLabel('Nilai total').fill('4,4jt');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Transaksi investasi disimpan.')).toBeVisible();
  await expect(page.locator('.hero .big')).toHaveText('Rp4.400.000');
  await expect(page.getByText('harga belum diisi')).toBeVisible();

  // harga per lembar -> nilai = 5 lot x 100 x 9.250
  await page.getByLabel('Harga sekarang BBCA').fill('9.250');
  await page.getByLabel('Harga sekarang BBCA').press('Enter');
  await expect(page.locator('.hero .big')).toHaveText('Rp4.625.000');
  await expect(page.locator('.hero .chipw')).toHaveText('+Rp225.000 (5,1%)');

  // jual melebihi yang dimiliki ditolak
  await page.getByRole('button', { name: 'Catat transaksi' }).click();
  await dlg.getByRole('radio', { name: 'Jual' }).click();
  await dlg.getByLabel('Kode / nama').fill('BBCA');
  await dlg.getByLabel('Jumlah (lot)').fill('6');
  await dlg.getByLabel('Nilai total').fill('5jt');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg.getByText('Jumlah jual lebih dari yang dimiliki (5 lot BBCA).')).toBeVisible();
  await dlg.getByLabel('Jumlah (lot)').fill('2');
  await dlg.getByLabel('Nilai total').fill('2jt');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.locator('.hero .stats')).toContainText('Untung terjual+Rp240.000'); // 2 lot: 2jt - 2 x 880rb
  await page.screenshot({ path: 'test-results/13-investasi.png', fullPage: true });

  // ubah lalu hapus + urungkan
  await page.getByRole('button', { name: /Beli BBCA/ }).click();
  await expect(dlg.getByRole('heading', { name: 'Ubah transaksi investasi' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Hapus' }).click();
  await expect(dlg.getByText('“Beli BBCA” Rp4.400.000 akan dihapus')).toBeVisible();
  await dlg.getByRole('button', { name: 'Hapus' }).click();
  await expect(page.getByText('Transaksi investasi dihapus.')).toBeVisible();
  await page.getByRole('button', { name: 'Urungkan' }).click();
  await expect(page.getByRole('button', { name: /Beli BBCA/ })).toBeVisible();
  await expect(page.locator('.hero .big')).toHaveText('Rp2.775.000'); // 3 lot x 100 x 9.250
});
