import { test, expect } from '@playwright/test';

test('bisa dibuka offline setelah kunjungan pertama', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // halaman kini dikendalikan service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Catat secepat kirim chat' })).toBeVisible();
  const m = await page.evaluate(() => fetch('./manifest.webmanifest').then(r => r.json()));
  expect(m.icons.length).toBe(3);
});
