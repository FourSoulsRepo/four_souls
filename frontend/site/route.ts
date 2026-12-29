// Routes of the rules website, in the URL fragment (ADR 026, 6), so
// GitHub Pages needs no rewrites and a payload never reaches a server:
//   #/<lang>/check/<data>    a situation and its answer
//   #/<lang>/rules/<rule ID> the rules text at that rule
//   #/<lang>/build/<step>/<data> a wizard step and its draft (ADR 038, 6)
//   #/<lang>/stack/<data>    a stack resolved step by step (ADR 039, 1)
// Without <lang> the page uses the browser's language (fallback).
import { isStep, steps, type StepId } from './draft/steps';

export type Route =
  | { lang: string; view: 'check'; data: string }
  | { lang: string; view: 'rules'; rule: string }
  | { lang: string; view: 'build'; step: StepId; data: string }
  | { lang: string; view: 'stack'; data: string };

// A language is a code of two or three letters; faq is a view (12.6).
const langCode = /^[a-z]{2,3}$/;
const views = new Set(['check', 'rules', 'build', 'faq', 'stack']);

// parseRoute reads a location hash. fallback is the language when the
// hash names none. canonical is true when the hash is already the
// route's own form; else the page replaces it with routeHash.
export function parseRoute(hash: string, fallback: string): { route: Route; canonical: boolean } {
  const parts = hash.replace(/^#?\/?/, '').split('/');
  let lang = fallback;
  const first = parts[0] ?? '';
  if (langCode.test(first) && !views.has(first)) {
    lang = first;
    parts.shift();
  }
  const [view = '', arg = '', data = ''] = parts;
  let route: Route;
  if (view === 'build') {
    // An unknown or missing step opens the first; the draft stays.
    route = { lang, view: 'build', step: isStep(arg) ? arg : steps[0], data };
  } else if (view === 'rules') {
    route = { lang, view: 'rules', rule: arg };
  } else if (view === 'check') {
    route = { lang, view: 'check', data: arg };
  } else if (view === 'stack') {
    route = { lang, view: 'stack', data: arg };
  } else {
    route = { lang, view: 'check', data: '' };
  }
  return { route, canonical: routeHash(route) === hash };
}

// routeHash is the hash of a route.
export function routeHash(r: Route): string {
  if (r.view === 'build') {
    return `#/${r.lang}/build/${r.step}${r.data === '' ? '' : `/${r.data}`}`;
  }
  const arg = r.view === 'rules' ? r.rule : r.data;
  return `#/${r.lang}/${r.view}${arg === '' ? '' : `/${arg}`}`;
}

// rulesHash links a rule ID in a language.
export function rulesHash(lang: string, rule: string): string {
  return routeHash({ lang, view: 'rules', rule });
}

// checkHash links a situation's data in a language.
export function checkHash(lang: string, data: string): string {
  return routeHash({ lang, view: 'check', data });
}

// stackHash links a stack's data, step by step, in a language.
export function stackHash(lang: string, data: string): string {
  return routeHash({ lang, view: 'stack', data });
}

// buildHash links a wizard step with its draft's data in a language.
export function buildHash(lang: string, step: StepId, data: string): string {
  return routeHash({ lang, view: 'build', step, data });
}

// replaceHash puts a hash in place of the current one. replaceState tells
// nobody, so the shell would keep the old route and miss a later click
// on it (37.8); it also keeps the entry's reading place (reading.ts).
export function replaceHash(hash: string): void {
  window.history.replaceState(window.history.state, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

// linkOf is the full address of a route's hash on this page.
export function linkOf(hash: string): string {
  return `${window.location.href.split('#')[0] ?? ''}${hash}`;
}
