import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './', // relatif: jalan di root domain maupun di sub-folder GitHub Pages
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Budget Bulanan', short_name: 'Budget', lang: 'id',
        description: 'Catatan keuangan harian dan anggaran bulanan. Data hanya di HP ini.',
        start_url: './#beranda', scope: './', display: 'standalone', orientation: 'portrait',
        background_color: '#f3f4f6', theme_color: '#1f4fd8',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Rekap bulan ini', url: './#rekap', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg}'],
        runtimeCaching: [{ // font Google: simpan sekali, lalu jalan offline
          urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'fonts', expiration: { maxEntries: 20 } },
        }],
      },
    }),
  ],
  test: { environment: 'node', include: ['tests/*.test.ts'] },
} as any);
