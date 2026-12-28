/// <reference types="vitest/config" />
import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {readFileSync} from 'node:fs'
import {leftovers, withoutNotes} from './src/leftovers.ts'
import {hasRulesFile} from './src/site/rulesFiles.ts'

// The rules website (ADR 026) is a second entry: vite --mode site and
// vite build --mode site. It is served under /four_souls/ as on GitHub
// Pages; mise run site puts site.wasm.gz and wasm_exec.js into .cache/site,
// its public folder, and renames the page to index.html. The app's
// build (wails build, npm run build) stays as it was.
const site = {
  base: '/four_souls/',
  publicDir: '../.cache/site',
  build: {
    outDir: 'dist-site',
    rolldownOptions: { input: 'site.html' },
  },
}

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

const english = new URL('./src/locales/en.json', import.meta.url)

// dropNotes leaves the translator notes of en.json out of every build
// (FR-32); the file keeps them (ADR 021), and so do dev and Vitest.
function dropNotes() {
  return {
    name: 'drop-notes',
    apply: 'build',
    enforce: 'pre',
    transform(json, id) {
      return id.endsWith('/src/locales/en.json') ? { code: withoutNotes(json), map: null } : null
    },
  }
}

// noLeftovers fails the app's and the site's build when it holds what
// must not ship: notes, server keys, the card gallery (leftovers.ts).
function noLeftovers() {
  return {
    name: 'no-leftovers',
    apply: (_, env) => env.command === 'build' && env.mode !== 'e2e',
    generateBundle(_, bundle) {
      const files = Object.values(bundle).map((file) =>
        file.type === 'chunk'
          ? { name: file.fileName, text: file.code, sources: file.moduleIds }
          : { name: file.fileName, text: typeof file.source === 'string' ? file.source : '', sources: [] },
      )
      const left = leftovers(files, readFileSync(english, 'utf8'))
      if (left.length > 0) {
        this.error(`left in the build: ${left.join('; ')} (FR-32, FR-37)`)
      }
    },
  }
}

// needRules fails the site build when it holds no rules file (ADR 055):
// a glob that matches nothing gives a site without rules, silently.
function needRules() {
  return {
    name: 'need-rules',
    apply: (_, env) => env.command === 'build' && env.mode === 'site',
    generateBundle(_, bundle) {
      const ids = Object.values(bundle).flatMap((file) => (file.type === 'chunk' ? file.moduleIds : []))
      if (!hasRulesFile(ids)) {
        this.error('no rules file in the site: .cache/engine/docs/rules is empty; run it as mise run site (ADR 055)')
      }
    },
  }
}

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => ({
  plugins: [react(), dropNotes(), noTestHooks(), noLeftovers(), needRules()],
  // Replaced as text at build time, so the default build keeps no hook code.
  define: { __TEST_HOOKS__: JSON.stringify(command === 'serve' || mode === 'e2e') },
  ...(mode === 'site' ? site : {}),
  ...(mode === 'e2e' ? e2e : {}),
  server: {
    // e2e runs (playwright.config.ts) watch no files: a Wails build or an
    // edit elsewhere would reload every test page and drop its game (19.12).
    ...(process.env.FOUR_SOULS_E2E === '1' ? { watch: null, hmr: false } : {}),
    fs: {
      // The dev-only fake bridge reads the real card text (src/fakeBridge.ts);
      // the site reads the rules text and the sample payloads.
      allow: ['.', '../pkg/card_db/data', '../.cache/engine', '../internal/website/testdata', '../.cache/site'],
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
