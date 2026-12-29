import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {dropNotes, noLeftovers} from '../vite.shared.ts'
import {hasRulesFile} from './rulesFiles.ts'

// needRules fails the site build when it holds no rules file (ADR 055):
// a glob that matches nothing gives a site without rules, silently.
function needRules() {
  return {
    name: 'need-rules',
    apply: (_, env) => env.command === 'build',
    generateBundle(_, bundle) {
      const ids = Object.values(bundle).flatMap((file) => (file.type === 'chunk' ? file.moduleIds : []))
      if (!hasRulesFile(ids)) {
        this.error('no rules file in the site: .cache/engine/docs/rules is empty; run it as mise run site (ADR 055)')
      }
    },
  }
}

// The rules website (ADR 026): from frontend/, npx vite site and
// npx vite build site. It is served under /four_souls/ as on GitHub
// Pages; mise run site puts site.wasm.gz and wasm_exec.js into .cache/site,
// its public folder. Paths here start at this folder.
export default defineConfig(({ command }) => ({
  base: '/four_souls/',
  publicDir: '../../.cache/site',
  plugins: [react(), dropNotes(), noLeftovers(), needRules()],
  // The app code the site shares has test hooks (ADR 044): off in a build.
  define: { __TEST_HOOKS__: JSON.stringify(command === 'serve') },
  build: {
    outDir: '../dist-site',
    // It is outside this folder, so Vite asks before it empties it.
    emptyOutDir: true,
  },
  server: {
    fs: {
      // The shared app code and node_modules, the rules text and the
      // sample payloads.
      allow: ['..', '../../.cache/engine', '../../internal/website/testdata', '../../.cache/site'],
    },
  },
}))
