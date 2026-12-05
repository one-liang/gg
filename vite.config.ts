/// <reference types="vitest/config" />
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// GitHub Pages 會把網站放在 https://one-liang.github.io/gg/ 底下
export default defineConfig({
  base: '/gg/',
  plugins: [vue()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
})
