import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'
import { offline } from './scripts/offline-plugin.mjs'

export default defineConfig({
  base: './',
  plugins: [preact(), offline()],
  define: { __VERSION__: JSON.stringify(process.env.npm_package_version ?? '0') },
  build: { target: 'es2022', cssTarget: ['safari16', 'chrome111'], assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'] },
} as any)
