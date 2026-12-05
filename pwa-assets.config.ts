import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// 從 public/logo.svg 產生 favicon、PWA 圖示與 apple-touch-icon：pnpm generate-pwa-assets
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background: '#6d28d9' } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: '#6d28d9' } },
  },
  images: ['public/logo.svg'],
})
