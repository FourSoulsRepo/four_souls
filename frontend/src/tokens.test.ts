import { describe, expect, it } from 'vitest';
import tokens from './tokens.css?raw';

// The app's colors (37.21, FR-55): tokens.css defines each one that is
// used often; the other stylesheets name it. The rules website has its
// own look and stylesheet.

// plain are the shades that need no name: black and white, see-through
// or not.
const plain = ['0 0 0', '255 255 255'];

// colorsOf reads each color a stylesheet writes out, as its channels: a
// copy with another alpha is the same color. Comments and url()s do not
// count.
function colorsOf(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\/|url\("[^"]*"\)/g, '');
  const hex = [...text.matchAll(/#([\da-f]{3,8})\b/gi)].map(([, h = '']) => {
    const long = h.length < 6 ? h.replace(/./g, '$&$&') : h;
    return [0, 2, 4].map((i) => parseInt(long.slice(i, i + 2), 16)).join(' ');
  });
  // rgb(1 2 3 / 50%), rgba(1, 2, 3, 0.5), and a token's bare channels.
  const channels = [...text.matchAll(/(?:rgba?\(|-rgb:)\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/gi)].map(([, r = '', g = '', b = '']) => `${r} ${g} ${b}`);
  return [...hex, ...channels].filter((c) => !plain.includes(c));
}

// repeats are the colors written out three times or more.
function repeats(sheets: string[]): string[] {
  const n = new Map<string, number>();
  for (const c of sheets.flatMap(colorsOf)) {
    n.set(c, (n.get(c) ?? 0) + 1);
  }
  return [...n].filter(([, times]) => times >= 3).map(([c]) => c);
}

describe('colors', () => {
  const sheets = import.meta.glob<string>(['./**/*.css', '!./tokens.css', '!./site/**'], { query: '?raw', import: 'default', eager: true });
  const named = colorsOf(tokens);

  it('writes no color out three times: it is a token', () => {
    expect(Object.keys(sheets).length).toBeGreaterThan(0);
    expect(repeats(Object.values(sheets))).toEqual([]);
  });

  it('writes no copy of a token', () => {
    expect(Object.entries(sheets).flatMap(([file, css]) => colorsOf(css).flatMap((c) => (named.includes(c) ? [`${file}: ${c}`] : [])))).toEqual([]);
  });

  it('uses every token', () => {
    const all = [tokens, ...Object.values(sheets)].join('\n');
    const unused = [...tokens.matchAll(/^ {2}(--[\w-]+):/gm)].flatMap(([, name = '']) => (all.includes(`var(${name})`) ? [] : [name]));
    expect(unused).toEqual([]);
  });
});

describe('colorsOf', () => {
  it.each([
    ['a hex color', '.a { color: #1d120a; }', ['29 18 10']],
    ['a short hex color', '.a { color: #1af; }', ['17 170 255']],
    ['a hex color with alpha', '.a { color: #1d120a80; }', ['29 18 10']],
    ['a see-through color', '.a { color: rgb(29 18 10 / 50%); }', ['29 18 10']],
    ['the old notation', '.a { color: rgba(29, 18, 10, 0.5); }', ['29 18 10']],
    ["a token's channels", ':root { --ink-rgb: 29 18 10; }', ['29 18 10']],
    ['black, white, a comment and a picture', '/* #1d120a */ .a { color: #fff; background: rgb(0 0 0 / 5%) url("data:%231d120a#1d120a"); }', []],
  ])('reads %s', (_, css, want) => {
    expect(colorsOf(css)).toEqual(want);
  });

  it('counts copies across files and notations', () => {
    expect(repeats(['.a { color: #1d120a; }', '.b { color: rgb(29 18 10 / 5%); }'])).toEqual([]);
    expect(repeats(['.a { color: #1d120a; }', '.b { color: rgb(29 18 10 / 5%); fill: #1D120A; }'])).toEqual(['29 18 10']);
  });
});
