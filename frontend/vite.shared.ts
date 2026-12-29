// Vite plugins of both builds: the app's (vite.config.ts) and the rules
// website's (site/vite.config.ts).
import {readFileSync} from 'node:fs'
import {leftovers, withoutNotes} from './src/leftovers.ts'

const english = new URL('./src/locales/en.json', import.meta.url)

// dropNotes leaves the translator notes of en.json out of every build
// (FR-32); the file keeps them (ADR 021), and so do dev and Vitest.
export function dropNotes() {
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
export function noLeftovers() {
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
