import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
  plugins: [react(), VitePWA({
    registerType: 'prompt',
    workbox: { globPatterns: ['**/*.{js,css,html,png,svg,webp}'] },
    manifest: {
      name: 'Setje', short_name: 'Setje', description: 'Log je krachttraining, ook zonder internet.', lang: 'nl',
      display: 'standalone', start_url: '.', scope: '.', background_color: '#12161c', theme_color: '#12161c',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
  })],
  test: { include: ['src/**/*.test.ts'] },
})
