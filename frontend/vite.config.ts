/// <reference types="vitest/config" />
import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {dropNotes, noLeftovers} from './vite.shared.ts'

// The e2e build (ADR 044): vite build --mode e2e. The test hooks stay in
// (__TEST_HOOKS__, src/vite-env.d.ts); the bundle is not minified and has
// source maps, so a failure names files and lines. mise run e2e serves it
// with vite preview --mode e2e.
const e2e = {
  build: {
    outDir: 'dist-e2e',
    minify: false,
    sourcemap: true,
  },
}

// noTestHooks fails the default build (Wails, npm run build) when test
// hook code is left in its bundle (ADR 044): the fake bindings, or the
// store handed to tests on window.
function noTestHooks() {
  return {
    name: 'no-test-hooks',
    apply: (_, env) => env.command === 'build' && env.mode === 'production',
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        const code = file.type === 'chunk' ? file.code : ''
        if (file.fileName.includes('fakeBridge') || code.includes('fourSouls')) {
          this.error(`test hooks left in the build: ${file.fileName} (ADR 044)`)
        }
      }
    },
  }
}

// The app's config; Vitest runs the website's tests with it too. The
// rules website has its own: site/vite.config.ts.
// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => ({
  plugins: [react(), dropNotes(), noTestHooks(), noLeftovers()],
  // Replaced as text at build time, so the default build keeps no hook code.
  define: { __TEST_HOOKS__: JSON.stringify(command === 'serve' || mode === 'e2e') },
  ...(mode === 'e2e' ? e2e : {}),
  server: {
    // e2e runs (playwright.config.ts) watch no files: a Wails build or an
    // edit elsewhere would reload every test page and drop its game (19.12).
    ...(process.env.FOUR_SOULS_E2E === '1' ? { watch: null, hmr: false } : {}),
    fs: {
      // The dev-only fake bridge reads the real card text (src/fakeBridge.ts).
      allow: ['.', '../pkg/card_db/data'],
    },
  },
  test: {
    // The animation inventory reads the CSS as text (animations.test.ts).
    css: true,
    // Vitest 5 keeps transformed files on disk across runs. A file with
    // import.meta.glob<T>( is cached too, so its file list goes stale:
    // the inventory tests then miss a new file (19.124). It saves 0.2 s.
    fsModuleCache: false,
  },
}))
