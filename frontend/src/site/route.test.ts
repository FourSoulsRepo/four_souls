import { describe, expect, it } from 'vitest';
import { buildHash, checkHash, parseRoute, routeHash, rulesHash, stackHash } from './route';

describe('routes (ADR 026, 6)', () => {
  it('reads a check link and a rule link', () => {
    expect(parseRoute('#/en/check/abc_-1', 'en')).toEqual({ route: { lang: 'en', view: 'check', data: 'abc_-1' }, canonical: true });
    expect(parseRoute('#/ru/rules/R-CARD-08', 'en')).toEqual({ route: { lang: 'ru', view: 'rules', rule: 'R-CARD-08' }, canonical: true });
  });

  it('without a language uses the fallback and asks for the full form', () => {
    const got = parseRoute('#/rules/R-CARD-08', 'en');
    expect(got).toEqual({ route: { lang: 'en', view: 'rules', rule: 'R-CARD-08' }, canonical: false });
    expect(routeHash(got.route)).toBe('#/en/rules/R-CARD-08');
    expect(parseRoute('#/check/xyz', 'de').route).toEqual({ lang: 'de', view: 'check', data: 'xyz' });
  });

  it('an empty or unknown hash opens the check view', () => {
    for (const hash of ['', '#', '#/', '#/en', '#/en/nothing']) {
      const got = parseRoute(hash, 'en');
      expect(got.route, hash).toEqual({ lang: 'en', view: 'check', data: '' });
      expect(got.canonical, hash).toBe(false);
    }
    expect(parseRoute('#/en/check', 'en').canonical).toBe(true);
  });

  it('a view name is no language', () => {
    expect(parseRoute('#/faq', 'en').route.lang).toBe('en');
  });

  it('builds the hashes it reads', () => {
    expect(rulesHash('en', 'R-STACK-03')).toBe('#/en/rules/R-STACK-03');
    expect(rulesHash('en', '')).toBe('#/en/rules');
    expect(checkHash('en', '')).toBe('#/en/check');
    expect(parseRoute(checkHash('en', 'q1-_'), 'ru').route).toEqual({ lang: 'en', view: 'check', data: 'q1-_' });
  });

  it('reads a wizard step with its draft (ADR 038, 6)', () => {
    expect(parseRoute('#/en/build/characters/ab_-1', 'en')).toEqual({ route: { lang: 'en', view: 'build', step: 'characters', data: 'ab_-1' }, canonical: true });
    expect(parseRoute('#/ru/build/players', 'en')).toEqual({ route: { lang: 'ru', view: 'build', step: 'players', data: '' }, canonical: true });
    expect(buildHash('en', 'review', 'q1')).toBe('#/en/build/review/q1');
    expect(buildHash('en', 'players', '')).toBe('#/en/build/players');
  });

  it('a wizard link without a known step opens the first step', () => {
    for (const hash of ['#/en/build', '#/en/build/nothing', '#/build']) {
      const got = parseRoute(hash, 'en');
      expect(got.route, hash).toEqual({ lang: 'en', view: 'build', step: 'players', data: '' });
      expect(got.canonical, hash).toBe(false);
    }
    expect(parseRoute('#/en/build/nothing/xyz', 'en').route).toEqual({ lang: 'en', view: 'build', step: 'players', data: 'xyz' });
  });

  it('reads a step-by-step stack link (ADR 039, 1)', () => {
    expect(parseRoute('#/en/stack/ab_-1', 'en')).toEqual({ route: { lang: 'en', view: 'stack', data: 'ab_-1' }, canonical: true });
    expect(parseRoute('#/stack', 'ru')).toEqual({ route: { lang: 'ru', view: 'stack', data: '' }, canonical: false });
    expect(stackHash('en', 'q1')).toBe('#/en/stack/q1');
    expect(stackHash('en', '')).toBe('#/en/stack');
  });
});
