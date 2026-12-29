import { describe, expect, it } from 'vitest';
import doc from '../../docs/wiki/Layers.md?raw';
import layers from './layers.css?raw';

// The inventory (19.26, ADR 015): layers.css holds every z-index layer,
// top first; docs/wiki/Layers.md lists them in the same order; the rest
// of the code only names them, or tags a number as local to its element.
// What is really drawn on top is checked in the browser: every e2e test
// ends with the audit of e2e/tests/stacking.ts.

// localMax: a local number is at most this far from 0, and no layer is,
// so the audit can tell the two apart.
const localMax = 3;

interface Scan {
  used: string[];
  bad: string[];
}

// scanLayers reads one stylesheet: the layers its rules use, and each
// z-index that is neither exactly var(--z-<id>) nor a small number
// tagged local, with its line. Comments do not count, but for the tag.
function scanLayers(css: string): Scan {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => (/^\/\*\s*layer: local\s*\*\/$/.test(c) ? '@local' : c.replace(/[^\n]/g, '')));
  const used: string[] = [];
  const bad: string[] = [];
  for (const m of text.matchAll(/(?<![\w-])(z-index|--z-[\w-]+)\s*:([^;}]*);?[ \t]*(@local)?/gi)) {
    const [, prop = '', raw = '', tag] = m;
    const value = raw.trim();
    const id = /^var\(--z-([a-z-]+)\)$/.exec(value)?.[1];
    if (prop.toLowerCase() === 'z-index' && id) {
      used.push(id);
    } else if (prop.toLowerCase() !== 'z-index' || !tag || !/^-?\d+$/.test(value) || Math.abs(Number(value)) > localMax) {
      bad.push(`${String(text.slice(0, m.index).split('\n').length)}: ${prop}: ${value}`);
    }
  }
  return { used, bad };
}

describe('layer inventory', () => {
  const sheets = import.meta.glob<string>(['./**/*.css', '../site/**/*.css', '!./layers.css'], { query: '?raw', import: 'default', eager: true });
  const code = import.meta.glob<string>(['./**/*.{ts,tsx}', '../site/**/*.{ts,tsx}', '!../**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
  const scans = Object.entries(sheets).map(([file, css]) => ({ file, ...scanLayers(css) }));

  // defined are the layers in layers.css, top first, with their numbers.
  const defined = [...layers.matchAll(/--z-([a-z-]+):\s*(-?\d+);/g)].map(([, id = '', z]) => ({ id, z: Number(z) }));

  // docIds are the ids in the first column of the inventory table.
  function docIds(): string[] {
    const table = doc.split('## Inventory')[1]?.split('\n## ')[0] ?? '';
    return [...table.matchAll(/^\| `([a-z-]+)` \|/gm)].map(([, id = '']) => id);
  }

  it('keeps the layers in order, top first', () => {
    expect(defined.length).toBeGreaterThan(0);
    defined.slice(1).forEach((d, i) => {
      expect(d.z, `--z-${d.id}`).toBeLessThan(defined.at(i)?.z ?? 0);
    });
  });

  it('gives no layer a number that local parts use', () => {
    expect(defined.filter((d) => Math.abs(d.z) <= localMax)).toEqual([]);
  });

  it('lists every layer in Layers.md, in the same order', () => {
    expect(docIds()).toEqual(defined.map((d) => d.id));
  });

  it('uses only named layers, or small numbers tagged local', () => {
    expect(scans.flatMap(({ file, bad }) => bad.map((b) => `${file}:${b}`))).toEqual([]);
  });

  it('names only layers that exist, and uses each one', () => {
    expect([...new Set(scans.flatMap((s) => s.used))].sort()).toEqual(defined.map((d) => d.id).sort());
  });

  // A z-index set by code would hide from the stylesheets.
  it('sets no z-index in code', () => {
    expect(Object.keys(code).length).toBeGreaterThan(0);
    expect(Object.entries(code).flatMap(([file, text]) => (/z-index|zIndex/i.test(text) ? [file] : []))).toEqual([]);
  });
});

// The mistakes planted in the review (FR-50), those a stylesheet shows.
// A layer inside a faded parent is the audit's (e2e/tests/layers.spec.ts).
describe('scanLayers', () => {
  it('takes a named layer and a small number tagged local', () => {
    expect(scanLayers('.a { z-index: var(--z-hand); }\n.b { z-index: -1; /* layer: local */ }')).toEqual({ used: ['hand'], bad: [] });
  });

  it.each([
    ['a value on its own line', '.a {\n  z-index:\n    5;\n}', '2: z-index: 5'],
    ['a space before the colon', '.a { z-index : 5; }', '1: z-index: 5'],
    ['a number tagged local that is over the window', '.a { position: fixed; z-index: 9999; /* layer: local */ }', '1: z-index: 9999'],
    ['a sum of a layer', '.a { z-index: calc(var(--z-hand) + 500); }', '1: z-index: calc(var(--z-hand) + 500)'],
    ['a layer with another number as its fallback', '.a { z-index: var(--z-hand, 5); }', '1: z-index: var(--z-hand, 5)'],
    ['a layer given another number', '.a { --z-hand: 500; }', '1: --z-hand: 500'],
    ['a last declaration with no semicolon', '.a{z-index:5}', '1: z-index: 5'],
  ])('refuses %s', (_, css, bad) => {
    expect(scanLayers(css)).toEqual({ used: [], bad: [bad] });
  });

  it('does not count a layer named only in a comment', () => {
    expect(scanLayers('/* z-index: var(--z-hand); */')).toEqual({ used: [], bad: [] });
  });
});
