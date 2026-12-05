/// <reference types="vitest/config" />
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages 會把網站放在 https://one-liang.github.io/gg/ 底下
export default defineConfig({
  base: '/gg/',
  plugins: [
    vue(),
    VitePWA({
      // 有新版本就在背景更新，下次打開直接是新版
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'logo.svg'],
      manifest: {
        name: 'PKGG・一局就好',
        short_name: 'PKGG',
        description: '六款一到三分鐘的小遊戲：疊高塔、火眼金睛、翻牌配對、一氣呵成、神機妙算、眼明手快。',
        lang: 'zh-Hant',
        theme_color: '#f7f7fb',
        background_color: '#f7f7fb',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 程式、樣式、頁面與圖示先存好，離線也能玩；字型切片很多，用到才存
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith('.woff2'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pkgg-fonts',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
})
