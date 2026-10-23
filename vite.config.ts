/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // Pinned so the dev origin is stable: the engine's CORS list names it, and
    // a silent fallback to another port would fail every API call.
    port: 5174,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    // The Claude Code hooks' own tests (.claude/hooks) and the build scripts'
    // (scripts/) run here too.
    include: ['src/**/*.test.{ts,tsx}', '.claude/hooks/**/*.test.mjs', 'scripts/**/*.test.mjs'],
    // `npm run test:coverage` only; `npm test` (and the pre-push gate) runs
    // without it. For information, with no threshold (engineering-rigour.md WI-6).
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/**/*.d.ts'],
      reporter: ['text-summary', 'json-summary', 'html'],
    },
  },
})
