import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Dead CSS (37.21, FR-58): every class a stylesheet of the app names is
// one the code can put on an element. The website's sheet is its own.

// classesOf are the classes in a stylesheet's selectors.
function classesOf(css: string): string[] {
  const selectors = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/[^{};]*[;}]/g, '}')
    .replace(/"[^"]*"/g, '');
  return [...new Set([...selectors.matchAll(/\.([a-z][\w-]*)/gi)].map(([, c = '']) => c))];
}

interface Words {
  // whole are the words of every string in the code.
  whole: Set<string>;
  // parts are the words a template finishes, as `size-${size}`: what
  // stands before and after its value, joined by a hyphen.
  parts: { before: string; after: string }[];
}

function wordsOf(sources: string[]): Words {
  const whole = new Set<string>();
  const parts: Words['parts'] = [];
  const add = (text: string) => {
    text.split(/\s+/).forEach((w) => whole.add(w));
  };
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node)) {
      add(node.text);
    } else if (ts.isTemplateExpression(node)) {
      let text = node.head.text;
      add(text);
      for (const { literal } of node.templateSpans) {
        const before = /\S+-$/.exec(text)?.[0] ?? '';
        const after = /^-\S+/.exec(literal.text)?.[0] ?? '';
        if (before || after) {
          parts.push({ before, after });
        }
        text = literal.text;
        add(text);
      }
    }
    ts.forEachChild(node, visit);
  };
  for (const code of sources) {
    visit(ts.createSourceFile('code.tsx', code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX));
  }
  return { whole, parts };
}

// dead are the classes no string of the code has, nor a template
// finishes with a string of the code or a number.
function dead(css: string, { whole, parts }: Words): string[] {
  const finished = (c: string) =>
    parts.some(({ before, after }) => {
      const value = c.slice(before.length, c.length - after.length);
      return before + value + after === c && (whole.has(value) || /^\d+$/.test(value));
    });
  return classesOf(css).filter((c) => !whole.has(c) && !finished(c));
}

describe('classes', () => {
  const sheets = import.meta.glob<string>(['./**/*.css', '!./site/**'], { query: '?raw', import: 'default', eager: true });
  const code = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./site/**', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });

  // It parses all the code: slow on a busy machine.
  it('has no rule for a class the code never sets', () => {
    const words = wordsOf(Object.values(code));
    expect(Object.entries(sheets).flatMap(([file, css]) => dead(css, words).map((c) => `${file}: .${c}`))).toEqual([]);
  }, 30_000);
});

describe('dead', () => {
  const css = '/* .gone */ .a.b > .c-red:is(.d, .e)::before, .f { color: rgb(0 0 0 / 0.5); }\n@media (width > 1px) { .g { background: url("x.svg"); } }';

  it('reads the classes of the selectors only', () => {
    expect(classesOf(css)).toEqual(['a', 'b', 'c-red', 'd', 'e', 'f', 'g']);
  });

  it.each([
    ['in a className', '<p className="x lan-head" />', []],
    ['in a condition', "<p className={on ? 'lan-head' : ''} />", []],
    ['finished by a template', "const part = 'head'; const c = `x lan-${part}`;", []],
    ['begun by a template', "const part = 'lan'; const c = `${part}-head`;", []],
    ['of a template with no such value', 'const c = `lan-${part}`;', ['lan-head']],
    ['as a part of a longer word', '<p className="lan-heads" />', ['lan-head']],
    ['only as a name or in a comment', '// lan-head\nconst a = lan-head;', ['lan-head']],
  ])('takes a class %s', (_, code, want) => {
    expect(dead('.lan-head { margin: 0; }', wordsOf([code]))).toEqual(want);
  });
});
