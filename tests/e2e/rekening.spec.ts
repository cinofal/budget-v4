import { test, expect } from '@playwright/test';

// Flow Figma "6 · Rekening": 03 kosong -> S13 atur -> 03c daftar -> catat transfer (03d) -> batalkan -> S14 ubah -> S15 hapus -> urungkan.
test('rekening: atur, saldo, transfer gajian, catat dari rekening, hapus', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lewati' }).click();
  await page.getByLabel('Gaji bersih per bulan').fill('7,5jt');
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.getByRole('button', { name: 'Pakai saran ini' }).click();
  await page.getByRole('link', { name: 'Anggaran' }).click();

  const dlg = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Atur rekening' }).click();
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg.getByText('Isi minimal satu nama rekening.')).toBeVisible();
  await dlg.getByLabel('Nama Rekening utama · gaji masuk ke sini').fill('BRI');
  await dlg.getByLabel('Saldo Rekening utama · gaji masuk ke sini').fill('2.350.000');
  await dlg.getByLabel('Nama Rekening dana darurat').fill('BSI');
  await dlg.getByLabel('Saldo Rekening dana darurat').fill('0');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('2 rekening disimpan.')).toBeVisible();

  // saran 7,5jt: dana darurat 15% = 1.130.000 -> transfer ke BSI
  await expect(page.getByText('Transfer Rp1.130.000 ke BSI')).toBeVisible();
  await page.getByRole('button', { name: 'Catat transfer gajian' }).click();
  await expect(page.getByText(/Transfer gajian .* sudah dicatat/)).toBeVisible();
  await page.getByRole('link', { name: 'Beranda' }).click();
  await expect(page.getByRole('button', { name: 'Rekening BSI, saldo Rp1.130.000' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rekening BRI, saldo Rp1.220.000' })).toBeVisible();

  // catat pengeluaran: default rekening gaji (BRI)
  await page.getByRole('button', { name: '↓ Pengeluaran' }).click();
  await expect(dlg.getByRole('radio', { name: 'BRI' })).toHaveAttribute('aria-checked', 'true');
  await dlg.getByLabel('Jumlah').fill('20rb');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByRole('button', { name: 'Rekening BRI, saldo Rp1.200.000' })).toBeVisible();

  // batalkan transfer gajian -> saldo kembali
  await page.getByRole('link', { name: 'Anggaran' }).click();
  await page.getByRole('button', { name: 'Batalkan' }).click();
  await expect(page.getByRole('button', { name: 'Catat transfer gajian' })).toBeVisible();

  // ubah rekening: biaya admin, samakan saldo
  await page.getByRole('button', { name: /^BSI/ }).click();
  await expect(dlg.getByRole('heading', { name: 'Rekening BSI' })).toBeVisible();
  await dlg.getByLabel('Saldo di aplikasi bank sekarang').fill('500rb');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Rekening disimpan.')).toBeVisible();
  await expect(page.getByText(/Saldo Rp500\.000/)).toBeVisible();

  // hapus + urungkan
  await page.getByRole('button', { name: /^BSI/ }).click();
  await dlg.getByRole('button', { name: 'Hapus' }).click();
  await expect(dlg.getByRole('heading', { name: 'Hapus rekening BSI?' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Hapus' }).click();
  await expect(page.getByText('Rekening BSI dihapus.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^BSI/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Urungkan' }).click();
  await expect(page.getByRole('button', { name: /^BSI/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/15-rekening.png', fullPage: true });
});
