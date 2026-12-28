import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './tokens.css';
import './style.css';
import './looks.css';
import './layers.css';
import { setFeelVars } from './feel';
import { markCalm } from './motionPref';

// The CSS reads its motions' times and curves from feel.ts.
setFeelVars(document.documentElement);

// ?fake swaps in fake Wails bindings for mise run e2e and mise run screenshots.
// Test hooks only (ADR 044): the release build drops the fixture entirely.
if (__TEST_HOOKS__ && new URLSearchParams(window.location.search).has('fake')) {
  await import('./fakeBridge');
}
const { App, Crashable } = await import('./App');
const { useApp: store } = await import('./store');
markCalm(document.documentElement, store);
// ?screen=cards opens the card gallery (test hooks only).
if (__TEST_HOOKS__ && new URLSearchParams(window.location.search).get('screen') === 'cards') {
  const { useApp } = await import('./store');
  useApp.setState({ screen: 'cards' });
}

// With fake bindings, tests reach the store to play event bursts.
if (__TEST_HOOKS__ && new URLSearchParams(window.location.search).has('fake')) {
  const { testHooks } = await import('./testHooks');
  Object.assign(window, { fourSouls: testHooks });
}

const container = document.getElementById('root');
if (!container) {
  throw new Error('root element is missing');
}

createRoot(container).render(
  <StrictMode>
    <Crashable>
      <App />
    </Crashable>
  </StrictMode>,
);
