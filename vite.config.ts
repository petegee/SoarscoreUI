/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { buildId } from './scripts/build-id.mjs'

// The commit and time of this build (engineering-rigour.md WI-9): shown in the
// person menu, and in index.html's <meta name="soarscore-build"> for the
// post-deploy smoke check. The commit is BUILD_SHA, else git, else "dev"
// (scripts/build-id.mjs).
const build = buildId()

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'soarscore-build-meta',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { name: 'soarscore-build', content: build.sha }, injectTo: 'head' },
      ],
    },
  ],
  define: {
    __BUILD_SHA__: JSON.stringify(build.sha),
    __BUILD_DATE__: JSON.stringify(build.date),
  },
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
    // index.css as written, for src/test/touchTargets.test.tsx: vitest
    // otherwise hands CSS (raw imports too) over empty.
    css: { include: [/src\/index\.css/] },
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
