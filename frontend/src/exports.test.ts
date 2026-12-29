import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Dead exports (37.27, FR-73). An export is there for another file:
// 1. A value no file imports drops its `export`; tsc then says when its
//    own file does not use it either.
// 2. A value only tests import, that its own file does not use, is dead:
//    the tests keep code the app never runs. So is a file only tests import.
// 3. A type may be exported to name a part of a signature: it is dead when
//    its own file does not use it either.

// forTests are the files and exports that are there for the tests.
const forTests = new Set([
  'frontend/src/testing.ts',
  'frontend/src/effectsFixture.ts',
  'frontend/src/history/fixture.ts',
  'frontend/site/draft/testDrafts.ts',
  'frontend/src/animations.ts resetClaims',
  // What each event kind does, or why nothing: compared with the engine's.
  'frontend/src/effects.ts effectKinds',
  'frontend/src/history/lines.ts historyKinds',
  // The check of the tutorials' step lists.
  'frontend/src/tutorial/guide.ts problems',
]);

// isTest: a file that runs in tests only. translations.test.ts is the
// translators' tool (mise run i18n).
const isTest = (file: string) => file.startsWith('e2e/') || (file.endsWith('.test.ts') && file !== 'frontend/src/translations.test.ts');

// resolved is the file an import names, if it is one of files.
function resolved(from: string, spec: string, files: ReadonlySet<string>): string | undefined {
  const base = new URL(spec, `file:///${from}`).pathname.slice(1);
  return spec.startsWith('.') ? [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, base].find((f) => files.has(f)) : undefined;
}

interface Taken {
  from: string;
  // names it takes; '*' is the whole file.
  names: string[];
}

const namesOf = (list: ts.NodeArray<ts.ImportSpecifier | ts.ExportSpecifier>) => list.map((e) => (e.propertyName ?? e.name).text);

// takenBy is what an import, a re-export or an import() takes.
function takenBy(node: ts.Node): Taken | undefined {
  let spec: ts.Node | undefined;
  let names = ['*'];
  if (ts.isImportDeclaration(node)) {
    const named = node.importClause?.namedBindings;
    spec = node.moduleSpecifier;
    names = [...(node.importClause?.name ? ['default'] : []), ...(named ? (ts.isNamedImports(named) ? namesOf(named.elements) : ['*']) : [])];
  } else if (ts.isExportDeclaration(node)) {
    spec = node.moduleSpecifier;
    names = node.exportClause && ts.isNamedExports(node.exportClause) ? namesOf(node.exportClause.elements) : ['*'];
  } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    spec = node.arguments[0];
  } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    spec = node.argument.literal;
  }
  return spec && ts.isStringLiteralLike(spec) ? { from: spec.text, names } : undefined;
}

interface Export {
  name: string;
  type: boolean;
}

// exportsOf are the names a statement exports. A default export is for
// a tool: a config, a reporter.
function exportsOf(node: ts.Statement): Export[] {
  if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
    return node.exportClause.elements.map((e) => ({ name: e.name.text, type: node.isTypeOnly || e.isTypeOnly }));
  }
  const kinds = ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []).map((m) => m.kind) : [];
  if (!kinds.includes(ts.SyntaxKind.ExportKeyword) || kinds.includes(ts.SyntaxKind.DefaultKeyword)) {
    return [];
  }
  if (ts.isVariableStatement(node)) {
    return node.declarationList.declarations.flatMap((d) => (ts.isIdentifier(d.name) ? [{ name: d.name.text, type: false }] : []));
  }
  const type = ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node);
  return (type || ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name ? [{ name: node.name.text, type }] : [];
}

// deadExports lists the dead exports of files (path → code), and the
// files only tests import.
function deadExports(sources: Record<string, string>): string[] {
  const files = new Set(Object.keys(sources));
  // users are the files that take an export ("file name") or anything of
  // a file ("file").
  const users = new Map<string, string[]>();
  const add = (key: string, user: string) => users.set(key, [...(users.get(key) ?? []), user]);
  const modules = Object.entries(sources).map(([file, code]) => {
    // words counts the names in the code, not in its comments or strings.
    const words = new Map<string, number>();
    const visit = (node: ts.Node) => {
      if (ts.isIdentifier(node)) {
        words.set(node.text, (words.get(node.text) ?? 0) + 1);
      }
      const taken = takenBy(node);
      const from = taken && resolved(file, taken.from, files);
      if (from) {
        add(from, file);
        taken.names.forEach((name) => add(`${from} ${name}`, file));
      }
      ts.forEachChild(node, visit);
    };
    const tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest);
    visit(tree);
    return { file, words, exports: tree.statements.flatMap(exportsOf) };
  });
  return modules.flatMap(({ file, words, exports }) => {
    const all = users.get(file) ?? [];
    if (!isTest(file) && all.length > 0 && all.every(isTest)) {
      return [file];
    }
    return exports.flatMap(({ name, type }) => {
      const by = [...(users.get(`${file} ${name}`) ?? []), ...(users.get(`${file} *`) ?? [])];
      const own = (words.get(name) ?? 0) > 1;
      const dead = by.length === 0 ? !type || !own : !own && !isTest(file) && by.every(isTest);
      return dead ? [`${file} ${name}`] : [];
    });
  });
}

describe('exports', () => {
  const code = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.d.ts', '../*.ts', '../site/**/*.{ts,tsx}', '../../e2e/**/*.ts', '!../../e2e/node_modules/**'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const sources = Object.fromEntries(Object.entries(code).map(([path, text]) => [new URL(path, 'file:///frontend/src/').pathname.slice(1), text]));

  // It parses all the code: slow on a busy machine. An entry of forTests
  // that is not needed fails too.
  it('has none that nobody needs', () => {
    expect(Object.keys(sources)).toEqual(expect.arrayContaining(['frontend/src/App.tsx', 'frontend/site/Site.tsx', 'frontend/vite.config.ts', 'e2e/tests/turn.ts']));
    expect(deadExports(sources).sort()).toEqual([...forTests].sort());
  }, 30_000);
});

describe('deadExports', () => {
  const app = 'frontend/src/a.ts';
  const user = 'frontend/src/dir/b.tsx';
  const test = 'frontend/src/a.test.ts';

  it.each([
    ['a value nobody imports', { [app]: 'export const a = 1; f(a);' }, [`${app} a`]],
    ['a value another file imports', { [app]: 'export const a = 1;', [user]: "import { a as b } from '../a';" }, []],
    ['a value of a file taken whole', { [app]: 'export const a = 1;', [user]: "import * as x from '../a';" }, []],
    ['a value of a file loaded late', { [app]: 'export const a = 1;', [user]: "void import('../a');" }, []],
    ['a value named in a comment only', { [app]: 'export const a = 1;', [user]: "// import { a } from '../a';" }, [`${app} a`]],
    ['a value only tests import', { [app]: 'export const a = 1; export const c = 2;', [user]: "import { c } from '../a';", [test]: "import { a } from './a';" }, [`${app} a`]],
    ['a value tests import and its file uses', { [app]: 'export const a = 1; export const c = a;', [user]: "import { c } from '../a';", [test]: "import { a } from './a';" }, []],
    ['a file only tests import', { [app]: 'export const a = 1; export const c = a;', [test]: "import { a, c } from './a';" }, [app]],
    ['a type its own file uses', { [app]: 'export interface T { n: number } export const a: T = { n: 1 };', [user]: "import { a } from '../a';" }, []],
    ['a type nobody uses', { [app]: 'export type T = number;' }, [`${app} T`]],
    ['a default export', { [app]: 'export default function a() {}' }, []],
  ])('judges %s', (_, sources, want) => {
    expect(deadExports(sources)).toEqual(want);
  });
});
