import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the app under /husopizza/ (set via GITHUB_PAGES in the deploy workflow)
const base = process.env.GITHUB_PAGES ? '/husopizza/' : '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'],
      manifest: {
        id: base,
        name: 'HusoPizza — Pizzateig & Backplan',
        short_name: 'HusoPizza',
        description: 'Pizzateig-Rechner mit anpassbaren Rezepten, Bäckerprozenten, Gär-Timeline und Erinnerungen.',
        theme_color: '#C83E2B',
        background_color: '#FAF6F0',
        display: 'standalone',
        orientation: 'portrait-primary',
        lang: 'de',
        start_url: base,
        scope: base,
        categories: ['food', 'lifestyle', 'utilities'],
        shortcuts: [
          {
            name: 'Mein Backplan',
            short_name: 'Backplan',
            description: 'Countdown & nächster Schritt',
            url: `${base}#backplan`,
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Pizza planen',
            short_name: 'Rezepte',
            description: 'Rezept wählen und Backplan starten',
            url: `${base}#rezepte`,
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Teigrechner',
            short_name: 'Teig',
            url: `${base}#teig`,
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
        screenshots: [
          { src: 'screenshots/rezepte.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Rezepte wählen' },
          { src: 'screenshots/teig.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Teigrechner mit Zutatenliste' },
          { src: 'screenshots/backplan.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Backplan mit Countdown & Erinnerungen' },
          { src: 'screenshots/desktop.png', sizes: '1280x800', type: 'image/png', form_factor: 'wide', label: 'HusoPizza am Computer' },
        ],
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        globIgnores: ['screenshots/**'],
        cleanupOutdatedCaches: true,
        importScripts: ['sw-notify.js'],
      },
      devOptions: {
        enabled: true,
      },
    }),
  ],
});
