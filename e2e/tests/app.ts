// The app's test hooks as the tests see them (ADR 044): window.fourSouls
// has the app's own types, so a field that moves or goes fails the
// typecheck (FR-94). Never write a shape of the store by hand here.
// Types only: a page.evaluate body runs in the page and can use them,
// but no value from this file.
import type { TestHooks } from '../../frontend/src/testHooks';

declare global {
  interface Window {
    // Set on every page opened with ?fake.
    fourSouls: TestHooks;
  }
}

// Store is the app's store, AppState what getState() returns.
export type Store = TestHooks['store'];
export type AppState = ReturnType<Store['getState']>;
