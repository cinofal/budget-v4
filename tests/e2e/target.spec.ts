import { test, expect } from '@playwright/test';

// Flow Figma "7 · Target & dana darurat": 03e -> S16b belum lengkap -> S16 -> 03e -> S17 ubah -> S18 hapus; 01f dana darurat terpakai.
test('target: buat, ubah setoran, hapus kembalikan potongan; dana darurat', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lewati' }).click();
  await page.getByLabel('Gaji bersih per bulan').fill('7,5jt');
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.getByRole('button', { name: 'Pakai saran ini' }).click();
  await page.getByRole('link', { name: 'Anggaran' }).click();
  await expect(page.getByText('Belum ada rekening dana darurat.')).toBeVisible();

  const dlg = page.getByRole('dialog');
  await page.getByRole('button', { name: /Tambah target/ }).click();
  await expect(dlg.getByText('Isi harganya dulu untuk melihat hitungan.')).toBeVisible();
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(dlg.getByText('Isi nama dan harganya.')).toBeVisible();

  // HP 8jt tunai, 6 bulan, tanpa inflasi -> perlu 1.334.000/bln; sisa anggaran 1.100.000 + potong hiburan
  await dlg.getByRole('radio', { name: 'HP' }).click();
  await dlg.getByLabel('Harga sekarang').fill('8jt');
  await expect(dlg.getByText('Rp1.334.000', { exact: true })).toBeVisible();
  await expect(dlg.getByText('6 bulan', { exact: true })).toBeVisible();
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText(/Target HP dibuat: nabung Rp1\.\d{3}\.000\/bulan\./)).toBeVisible();
  await expect(page.locator('button.goal', { hasText: 'Target: HP' })).toBeVisible();
  const hiburan = page.getByLabel('Anggaran Hiburan / jajan / nongkrong');
  const cut = await hiburan.inputValue();
  expect(cut).not.toBe('1.130.000');

  await page.locator('button.goal', { hasText: 'Target: HP' }).click();
  await expect(dlg.getByRole('heading', { name: 'Target: HP' })).toBeVisible();
  await dlg.getByLabel('Setoran per bulan').fill('2jt');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByLabel('Anggaran Target: HP')).toHaveValue('2.000.000');

  await page.locator('button.goal', { hasText: 'Target: HP' }).click();
  await dlg.getByRole('button', { name: 'Hapus' }).click();
  await expect(dlg.getByText(/dikembalikan/)).toBeVisible();
  await dlg.getByRole('button', { name: 'Hapus' }).click();
  await expect(page.getByText('Target HP dihapus.')).toBeVisible();
  await expect(hiburan).toHaveValue('1.130.000');

  // dana darurat: rekening darurat, pakai 300rb dari BSI -> peringatan Beranda -> isi ulang
  await page.getByRole('button', { name: 'Atur rekening' }).click();
  await dlg.getByLabel('Nama Rekening utama · gaji masuk ke sini').fill('BRI');
  await dlg.getByLabel('Nama Rekening dana darurat').fill('BSI');
  await dlg.getByLabel('Saldo Rekening dana darurat').fill('4,5jt');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText(/Dana darurat · BSI/)).toBeVisible();
  await expect(page.getByText('Rp4.500.000 / Rp22.560.000')).toBeVisible(); // 6 x kebutuhan 3.760.000
  await page.getByRole('link', { name: 'Beranda' }).click();
  await page.getByRole('button', { name: '↓ Pengeluaran' }).click();
  await dlg.getByLabel('Jumlah').fill('300rb');
  await dlg.getByRole('radio', { name: 'BSI' }).click();
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await page.getByRole('button', { name: /Dana darurat terpakai Rp300\.000/ }).click();
  await expect(dlg.getByLabel('Jumlah')).toHaveValue('300000');
  await expect(dlg.getByRole('radio', { name: 'BRI' })).toHaveAttribute('aria-checked', 'true');
  await dlg.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText(/Dana darurat terpakai/)).toHaveCount(0);
  await page.getByRole('link', { name: 'Anggaran' }).click();
  await page.getByText('Target & dana darurat').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/19-target.png' });
});
