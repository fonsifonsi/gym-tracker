import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'
import { offline } from './scripts/offline-plugin.mjs'

export default defineConfig({
  base: './',
  plugins: [preact(), offline()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'] },
} as any)
