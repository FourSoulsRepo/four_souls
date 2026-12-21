/// <reference types="vite/client" />

// __TEST_HOOKS__ guards every test hook (ADR 044): ?fake, ?nosplash,
// ?screen=cards, the store on window, the test language and the
// missing-key warnings. vite.config.ts sets it: on for the dev server,
// Vitest and the e2e build, off for the default build, which then
// drops the hook code.
declare const __TEST_HOOKS__: boolean;

interface ImportMetaEnv {
  // VITE_LOCALE is the language fake settings start in (LOCALE=qps mise run screenshots).
  readonly VITE_LOCALE?: string;
}

interface ImportMetaEnv {
  // mise run i18n sets them (translations.test.ts): the language to check
  // in full, and the one area its todo.json holds.
  readonly I18N_LOCALE?: string;
  readonly I18N_AREA?: string;
}
