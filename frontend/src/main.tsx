import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './layers.css';
import { setFeelVars } from './feel';

// The CSS reads its motions' times and curves from feel.ts.
setFeelVars(document.documentElement);

// ?fake swaps in fake Wails bindings for mise run e2e and mise run screenshots.
// Test hooks only (ADR 044): the release build drops the fixture entirely.
if (__TEST_HOOKS__ && new URLSearchParams(window.location.search).has('fake')) {
  await import('./fakeBridge');
}
const { App, Crashable } = await import('./App');
// ?screen=cards opens the card gallery (test hooks only).
if (__TEST_HOOKS__ && new URLSearchParams(window.location.search).get('screen') === 'cards') {
  const { useApp } = await import('./store');
  useApp.setState({ screen: 'cards' });
}

// With fake bindings, tests reach the store to play event bursts.
if (__TEST_HOOKS__ && new URLSearchParams(window.location.search).has('fake')) {
  const { useApp, dropConnection } = await import('./store');
  const { clashes } = await import('./animations');
  const { draws } = await import('./draws');
  const { setLostDialogAfter } = await import('./reconnect');
  const { liveSounds, loadSounds, playSound } = await import('./sounds');
  const sounds = { load: loadSounds, play: playSound, live: liveSounds };
  const { testGuide } = await import('./tutorial/testGuide');
  (window as unknown as { fourSouls: unknown }).fourSouls = { store: useApp, drop: dropConnection, clashes, draws, lostDialogAfter: setLostDialogAfter, sounds, testGuide };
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
