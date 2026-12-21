import { test, expect } from '@playwright/test';

test('onboarding, anggaran, ubah pos, rekap', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Catat secepat kirim chat' })).toBeVisible();
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.getByRole('button', { name: 'Mulai' }).click();
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await expect(page.getByText('Isi gaji bersihnya dulu (angka, mis. 7500000 atau 7,5jt), atau pilih Isi sendiri.')).toBeVisible();
  await page.screenshot({ path: 'test-results/06-sambutan-error.png' });
  await page.getByLabel('Gaji bersih per bulan').fill('7,5jt');
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await expect(page.getByRole('heading', { name: 'Ini saran anggaranmu' })).toBeVisible();
  await expect(page.getByText('Rp3.760.000')).toBeVisible();
  await page.screenshot({ path: 'test-results/07-saran.png' });
  await page.getByRole('button', { name: 'Ubah dulu' }).click();
  await expect(page.getByLabel('Anggaran Makan')).toHaveValue('1.350.000');
  await expect(page.getByText('Rp1.100.000')).toBeVisible(); // belum dialokasikan (cadangan 15%)

  // ubah nominal langsung
  await page.getByLabel('Anggaran Listrik').fill('300rb');
  await page.getByLabel('Anggaran Listrik').press('Enter');
  await expect(page.getByLabel('Anggaran Listrik')).toHaveValue('300.000');

  // tambah pos lewat sheet
  await page.getByRole('button', { name: '+ Tambah pos kebutuhan' }).click();
  const sheet = page.getByRole('dialog', { name: 'Tambah pos' });
  await sheet.getByRole('textbox', { name: 'Nama pos' }).fill('Makan');
  await sheet.getByRole('button', { name: 'Simpan' }).click();
  await expect(sheet.getByText('Nama pos sudah dipakai.')).toBeVisible();
  await sheet.getByRole('textbox', { name: 'Nama pos' }).fill('Parkir');
  await sheet.getByRole('textbox', { name: /Anggaran per bulan/ }).fill('50rb');
  await sheet.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByLabel('Anggaran Parkir')).toHaveValue('50.000');

  // rencana nanti belum dipakai
  await page.getByRole('radio', { name: 'Rencana nanti' }).click();
  await expect(page.getByText('Rencana ini belum dipakai untuk Beranda & Rekap.')).toBeVisible();
  await page.screenshot({ path: 'test-results/04-anggaran.png', fullPage: true });

  // catat dua transaksi lalu lihat rekap
  await page.goto('/#beranda');
  for (const q of ['gaji 7,5jt bca', 'makan siang 25rb qris', 'kopi 30rb tunai']) {
    await page.getByRole('textbox', { name: 'Ketik cepat' }).fill(q);
    await page.getByRole('textbox', { name: 'Ketik cepat' }).press('Enter');
    await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await page.getByRole('link', { name: 'Rekap' }).first().click();
  await expect(page.getByText('Per metode bayar')).toBeVisible();
  await expect(page.getByText('Rp25.000 · 45%')).toBeVisible();
  await page.screenshot({ path: 'test-results/05-rekap.png', fullPage: true });
});
