import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Every button rises under the pointer and sinks when pressed in one way,
// looks the same disabled, and has the gold focus ring (37.30, the owner,
// 2026-12-28). looks.css says so for the element itself, so a new button
// has it all with no class. Here: no other rule takes it from a button.
// e2e/tests/buttons.spec.ts checks what the browser draws.

// own are the rules that do, each with what it means.
const own = new Map([
  ['.card-button | --lift', 'A card rises higher, by --rise.'],
  ['.card-button | transition', 'So it rises slower.'],
  ['.card-button:is(:focus-visible, .picked) | translate', 'The picked card stays up.'],
  ['.replay-speeds button | --lift', 'A part of one slip: moved, it would leave a hole.'],
  ['.replay-speeds button | --press', 'As above.'],
  [".turn-action[aria-disabled='true'] | filter", 'Not yet, with a reason: a dark icon (F-12).'],
  [".turn-action[aria-disabled='true'] | opacity", 'As above.'],
  ['.turn-action.down | filter', 'Picking what the action is for: lit, though it takes no click (F-13).'],
  ['.turn-action.down | opacity', 'As above.'],
]);

// shared are the properties the shared rules set.
const shared = ['translate', 'transform', 'filter', 'opacity', 'outline', 'outline-width', 'outline-style', 'outline-color', 'transition', '--lift', '--press'];

// buttonClasses are the classes the code gives to <button> elements.
function buttonClasses(sources: string[]): Set<string> {
  const out = new Set<string>();
  const strings = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
      node.text.split(/\s+/).filter(Boolean).forEach((c) => out.add(c));
    }
    ts.forEachChild(node, strings);
  };
  const visit = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === 'button') {
      for (const a of node.attributes.properties) {
        if (ts.isJsxAttribute(a) && a.name.getText() === 'className' && a.initializer) {
          strings(a.initializer);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  for (const code of sources) {
    visit(ts.createSourceFile('code.tsx', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  }
  return out;
}

// split cuts a selector at a separator outside its parentheses.
function split(selector: string, at: RegExp): string[] {
  const out = [''];
  let depth = 0;
  for (const c of selector) {
    depth += c === '(' ? 1 : c === ')' ? -1 : 0;
    if (depth === 0 && at.test(c)) {
      out.push('');
    } else {
      out.push(`${out.pop() ?? ''}${c}`);
    }
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

// taken are the shared properties a stylesheet sets on a button itself,
// as "selector | property".
function taken(css: string, classes: Set<string>): string[] {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  return rules.flatMap(([, selectors = '', body = '']) =>
    split(selectors.trim(), /,/).flatMap((selector) => {
      const last = split(selector, /[\s>+~]/).at(-1) ?? '';
      const named = [...last.matchAll(/\.([\w-]+)/g)].some(([, c = '']) => classes.has(c));
      if (last.includes('::') || !(named || /^button\b|\(button\b/.test(last))) {
        return [];
      }
      const set = split(body, /;/).map((d) => d.split(':')[0]?.trim() ?? '');
      return set.filter((p) => shared.includes(p)).map((p) => `${selector} | ${p}`);
    }),
  );
}

describe('buttons', () => {
  const sheets = import.meta.glob<string>(['./**/*.css', '!./site/**'], { query: '?raw', import: 'default', eager: true });
  const code = import.meta.glob<string>(['./**/*.tsx', '!./site/**'], { query: '?raw', import: 'default', eager: true });

  it('take no part of the shared look away', () => {
    const classes = buttonClasses(Object.values(code));
    expect(classes).toContain('end-turn');
    // But for the shared rules themselves.
    const all = Object.entries(sheets).flatMap(([file, css]) => taken(css, classes).filter((r) => file !== './looks.css' || !/^button\b/.test(r)));
    expect(all.sort()).toEqual([...own.keys()].sort());
  }, 30_000);
});

describe('taken', () => {
  const classes = buttonClasses(['<button className={`big${on ? " lit" : ""}`} disabled />', '<div className="plate" />']);

  it.each([
    ['its own disabled look', '.big:disabled { opacity: 0.4; }', ['.big:disabled | opacity']],
    ['no focus ring', '.x .lit { outline: none; }', ['.x .lit | outline']],
    ['no way down', '.big { --press: 0rem; }', ['.big | --press']],
    ['a rule by element', '.x button:hover { translate: 0 1px; }', ['.x button:hover | translate']],
    ['one of a list', '.a, :is(.big, .c):active { translate: none; }', [':is(.big, .c):active | translate']],
    ['its place and colors', '.big { color: red; --depth: 1px; outline-offset: 1px; }', []],
    ['a part in it, or its halo', '.big .icon { opacity: 0.5; } .big::before { opacity: 1; }', []],
    ['another element', '.plate:hover { translate: 0 1px; }', []],
  ])('finds %s', (_, css, want) => {
    expect(taken(css, classes)).toEqual(want);
  });
});
