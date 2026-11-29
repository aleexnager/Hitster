/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH permite publicar en un subdirectorio (p. ej. GitHub Pages: /Hitster/).
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Temazos — el juego de la línea del tiempo musical',
        short_name: 'Temazos',
        description: 'Escucha, adivina el año y ordena las canciones en tu línea del tiempo. Juego de fiesta multijugador.',
        lang: 'es',
        theme_color: '#14082b',
        background_color: '#14082b',
        display: 'standalone',
        orientation: 'any',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: `${base}index.html`,
      },
    }),
  ],
  build: {
    // peerjs + motion + catálogo: un único bundle es aceptable para una PWA cacheada
    chunkSizeWarningLimit: 800,
  },
  test: {
    environment: 'node',
  },
});
