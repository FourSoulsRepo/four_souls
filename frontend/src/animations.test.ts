import ts from 'typescript';
import { beforeEach, describe, expect, it } from 'vitest';
import doc from '../../docs/wiki/Animations.md?raw';
import { arrivedBy, claim, claimDeal, claimEffect, claimed, clashes, dealKey, forgetClaims, nextBeat, resetClaims } from './animations';
import type { Effect } from './effects';

describe('claims', () => {
  beforeEach(() => {
    resetClaims();
  });

  it('lets one animation bring a card, and the pop-in sees it', () => {
    expect(claim('pin', 'arrive', 'place')).toBe(true);
    expect(claimed('pin', 'arrive')).toBe(true);
    nextBeat();
    expect(claimed('pin', 'arrive')).toBe(false);
    expect(clashes).toEqual([]);
  });

  it('finds two animations that bring one card in one update', () => {
    expect(claimEffect({ kind: 'place', from: ['deck-monster'], to: ['monster-slot-0'], card: 'pin', back: 'monster' })).toBe(true);
    expect(claimEffect({ kind: 'fly', from: ['deck-monster'], to: ['monster-slot-0'], card: 'pin', back: 'monster' })).toBe(false);
    expect(clashes).toEqual([{ card: 'pin', job: 'arrive', first: 'place', second: 'fly' }]);
  });

  it('lets the same animation bring two copies, and a card arrive again later', () => {
    expect(claim('a_penny', 'arrive', 'fly')).toBe(true);
    expect(claim('a_penny', 'arrive', 'fly')).toBe(true);
    nextBeat();
    expect(claim('a_penny', 'arrive', 'place')).toBe(true);
    expect(clashes).toEqual([]);
  });

  it('finds a card shown large twice in one update', () => {
    expect(claimEffect({ kind: 'reveal', card: 'pin', deck: ['deck-monster'] })).toBe(true);
    expect(claimEffect({ kind: 'reveal', card: 'pin', deck: ['deck-monster'] })).toBe(false);
    expect(clashes).toEqual([{ card: 'pin', job: 'show', first: 'reveal', second: 'reveal' }]);
  });

  it('finds a card shown large in two updates in a row (19.4)', () => {
    expect(claimEffect({ kind: 'reveal', card: 'pin', deck: ['deck-monster'] })).toBe(true);
    nextBeat();
    expect(claimEffect({ kind: 'reveal', card: 'pin', deck: ['deck-monster'] })).toBe(false);
    nextBeat();
    nextBeat();
    expect(claimEffect({ kind: 'reveal', card: 'pin', deck: ['deck-monster'] })).toBe(true);
    expect(clashes).toEqual([{ card: 'pin', job: 'show', first: 'reveal', second: 'reveal' }]);
  });

  it('claims an own draw\'s card, and only that (20.7)', () => {
    expect(claimEffect({ kind: 'draw', from: ['deck-loot'], to: ['hand-0'], card: 'a_penny', own: true, pace: 1 })).toBe(true);
    expect(arrivedBy('a_penny')).toBe('loot-draw');
    expect(claimEffect({ kind: 'draw', from: ['deck-loot'], to: ['hand-1'], own: false, pace: 1 })).toBe(true);
    nextBeat();
    expect(arrivedBy('a_penny')).toBeUndefined();
    expect(clashes).toEqual([]);
  });

  // A card may fly to the loot discard and be drawn back from it in one
  // update: two arrivals at two places, no clash (19.134).
  it('lets a card fly to the discard and be drawn back in one update', () => {
    expect(claimEffect({ kind: 'fly', from: ['hand-1'], to: ['discard-loot'], card: 'three_cents', back: 'loot' })).toBe(true);
    expect(claimEffect({ kind: 'draw', from: ['discard-loot'], to: ['hand-0', 'player-0'], card: 'three_cents', own: true, pace: 1 })).toBe(true);
    expect(arrivedBy('three_cents')).toBe('loot-draw');
    expect(clashes).toEqual([]);
  });

  // Another player may play two copies of a loot card in two updates in
  // a row: two objects, two cards, no clash (19.136). One object shown
  // twice, or a show with no object, still clashes (19.4).
  it('lets two copies of a played card show in two updates in a row', () => {
    const played = (object?: number) => ({ kind: 'played' as const, card: 'two_cents', who: 'Bob', from: ['hand-1'], to: ['stack'], ...(object === undefined ? {} : { object }) });
    expect(claimEffect(played(512))).toBe(true);
    nextBeat();
    expect(claimEffect(played(514))).toBe(true);
    expect(clashes).toEqual([]);
    nextBeat();
    expect(claimEffect(played(514))).toBe(false);
    nextBeat();
    nextBeat();
    expect(claimEffect(played(520))).toBe(true);
    nextBeat();
    expect(claimEffect(played())).toBe(false);
    expect(clashes).toEqual([
      { card: 'two_cents', job: 'show', first: 'played', second: 'played' },
      { card: 'two_cents', job: 'show', first: 'played', second: 'played' },
    ]);
  });

  it('claims nothing for effects that bring no card', () => {
    expect(claimEffect({ kind: 'dice', value: 3, label: '', player: 0 })).toBe(true);
    expect(claimEffect({ kind: 'fly', from: ['deck-loot'], to: ['hand-1'], back: 'loot' })).toBe(true);
    expect(clashes).toEqual([]);
  });
});

// The inventory: every animation in the code carries an "anim: <id>"
// tag, and docs/wiki/Animations.md has a row for each id (19.6).
describe('a choice deal, then a reveal (19.139)', () => {
  it('lets a card dealt in a look be revealed in the next update', () => {
    resetClaims();
    expect(claim('stoney', 'show', 'choice-deal')).toBe(true);
    nextBeat();
    expect(claim('stoney', 'show', 'reveal')).toBe(true);
    expect(clashes).toEqual([]);
  });

  it('still finds a reveal in the same update, or a deal right after a reveal', () => {
    resetClaims();
    claim('stoney', 'show', 'choice-deal');
    expect(claim('stoney', 'show', 'reveal')).toBe(false);
    resetClaims();
    claim('fly', 'show', 'reveal');
    nextBeat();
    expect(claim('fly', 'show', 'choice-deal')).toBe(false);
  });
});

describe('a deal of another copy after a play (19.141)', () => {
  it('tells two copies apart by their objects', () => {
    resetClaims();
    expect(claim('bomb', 'show', 'played', { object: 797 })).toBe(true);
    nextBeat();
    expect(claim('bomb', 'show', 'choice-deal', { object: 798 })).toBe(true);
    expect(clashes).toEqual([]);
  });

  it('still finds the same copy shown twice', () => {
    resetClaims();
    claim('bomb', 'show', 'played', { object: 797 });
    nextBeat();
    expect(claim('bomb', 'show', 'choice-deal', { object: 797 })).toBe(false);
  });
});

// Seed 780402: Chest is revealed on top of the monster deck (object
// 54) and put back; in the same update Tumor dies and Chest is revealed
// into the slot (object 684). Two public events, two objects: no clash.
describe('one card revealed on its deck, then into a slot (19.191)', () => {
  beforeEach(() => {
    resetClaims();
  });

  const reveal = (object?: number): Effect => ({ kind: 'reveal', card: 'chest', deck: ['deck-monster'], ...(object === undefined ? {} : { object }) });

  it('lets two objects of one card show in one update, or in two in a row', () => {
    expect(claimEffect(reveal(54))).toBe(true);
    expect(claimEffect(reveal(684))).toBe(true);
    nextBeat();
    expect(claimEffect(reveal(700))).toBe(true);
    expect(clashes).toEqual([]);
  });

  it('still finds one object shown twice, or a reveal with no object (19.4)', () => {
    expect(claimEffect(reveal(54))).toBe(true);
    expect(claimEffect(reveal(54))).toBe(false);
    nextBeat();
    expect(claimEffect(reveal(54))).toBe(false);
    expect(claimEffect(reveal())).toBe(false);
    expect(clashes).toHaveLength(3);
  });

  it("keeps every claim: a later copy never hides an earlier copy's", () => {
    expect(claim('chest', 'show', 'reveal', { object: 54 })).toBe(true);
    expect(claim('chest', 'show', 'reveal', { object: 684 })).toBe(true);
    expect(claim('chest', 'show', 'played', { object: 54 })).toBe(false);
    expect(clashes).toEqual([{ card: 'chest', job: 'show', first: 'reveal', second: 'played' }]);
  });

  it('tells arrivals of two copies at one place apart by their objects', () => {
    const fly = (object: number): Effect => ({ kind: 'fly', from: ['hand-1'], to: ['discard-loot'], card: 'bomb', back: 'loot', object });
    const place = (object: number): Effect => ({ kind: 'place', from: ['deck-loot'], to: ['discard-loot'], card: 'bomb', back: 'loot', object });
    const draw = (object: number): Effect => ({ kind: 'draw', from: ['deck-loot'], to: ['discard-loot'], card: 'bomb', own: true, pace: 1, object });
    expect(claimEffect(fly(1))).toBe(true);
    expect(claimEffect(place(2))).toBe(true);
    expect(claimEffect(draw(3))).toBe(true);
    expect(arrivedBy('bomb')).toBe('loot-draw');
    expect(claimed('bomb', 'arrive')).toBe(true);
    expect(clashes).toEqual([]);
    expect(claimEffect(place(1))).toBe(false);
    expect(claimEffect(draw(2))).toBe(false);
    expect(clashes).toEqual([
      { card: 'bomb', job: 'arrive', first: 'fly', second: 'place' },
      { card: 'bomb', job: 'arrive', first: 'place', second: 'loot-draw' },
    ]);
  });

  it('deals two copies in one choice as two cards, once per prompt', () => {
    const cards = [
      { card: 'chest', object: 54 },
      { card: 'chest', object: 55 },
      { card: 'fly', object: undefined },
    ];
    expect(claimDeal(9, cards)).toEqual(new Set([dealKey('chest', 54), dealKey('chest', 55), 'fly']));
    expect(claimDeal(9, cards).size).toBe(3);
    expect(clashes).toEqual([]);
    // A deal right after another reveal of the same object holds it.
    resetClaims();
    claim('chest', 'show', 'reveal', { object: 54 });
    nextBeat();
    expect(claimDeal(10, cards)).toEqual(new Set([dealKey('chest', 55), 'fly']));
  });

  it("forgets a left game's deals: the next game's deal at that step flies (19.227)", () => {
    expect(claimDeal(0, [{ card: 'old', object: 3 }])).toEqual(new Set([dealKey('old', 3)]));
    forgetClaims();
    nextBeat();
    expect(claimDeal(0, [{ card: 'new', object: 3 }])).toEqual(new Set([dealKey('new', 3)]));
  });
});

// The inventory (ADR 012, 37.18): every motion in the code has a tag, a
// comment of its own on the line above it: `anim: <id>`. Animations.md
// has one row per id, and names each file that holds its tag.

interface Motion {
  file: string;
  line: number;
  what: string;
  // transition: a CSS transition; only that may answer the pointer.
  transition: boolean;
  // ids are the tag's; none when it has no tag.
  ids: string[];
}

interface Scan {
  motions: Motion[];
  // stray are tags with no motion under them.
  stray: string[];
  // shared are the motions several rows use, by name: a function, or a
  // @keyframes. tag are the ids it lists, uses the ids of its uses.
  shared: { name: string; at: string; tag: string[]; uses: string[] }[];
}

// idsOf are the ids of a tag; none when a comment is no tag, or says more.
function idsOf(comment: string): string[] {
  const ids = /^anim: (.+)$/.exec(comment.trim())?.[1]?.split(', ') ?? [];
  return ids.every((id) => /^[a-z-]+$/.test(id)) ? ids : [];
}
const lineAt = (text: string, at: number) => text.slice(0, at).split('\n').length;
const strayTag = (file: string, line: number, ids: string[]) => `${file}:${String(line)}: "anim: ${ids.join(', ')}" is above no motion`;

// moves are the CSS properties that move something; a time alone does
// not, but for a transition: that is of every property then.
const moves = /^(?:-webkit-)?(?:transition|animation(?:-name)?$)/i;
const isTransition = /^(?:-webkit-|webkit)?transition/i;

// scanCss reads the stylesheets: each @keyframes, animation and
// transition, however its lines are broken. "none" is no motion.
function scanCss(files: [string, string][]): Scan {
  const motions: Motion[] = [];
  const stray: string[] = [];
  const frames: { name: string; at: string; tag: string[] }[] = [];
  const plays: { names: string[]; ids: string[] }[] = [];
  const site = /@[\w-]*keyframes\s+([\w-]+)|([\w-]+)\s*:([^;{}]*)/gi;
  for (const [file, css] of files) {
    // tags are the ids of each tag, by where its comment ends.
    const tags = new Map<number, string[]>();
    // Comments and strings are blanked, so every place stays the same.
    const text = css.replace(/\/\*[\s\S]*?\*\/|"[^"\n]*"|'[^'\n]*'/g, (c, at: number) => {
      const ids = idsOf(c.slice(2, -2));
      if (ids.length > 0) {
        tags.set(at + c.length, ids);
      }
      return c.replace(/[^\n]/g, ' ');
    });
    for (const m of text.matchAll(site)) {
      const [, name, prop = '', raw = ''] = m;
      const value = raw.trim();
      if (!name && (!moves.test(prop) || value.replace('!important', '').trim() === 'none')) {
        continue;
      }
      const above = css.slice(0, m.index).trimEnd().length;
      const ids = tags.get(above) ?? [];
      tags.delete(above);
      const line = lineAt(css, m.index);
      motions.push({ file, line, what: name ? `@keyframes ${name}` : prop, transition: isTransition.test(prop), ids });
      if (name) {
        frames.push({ name, at: `${file}:${String(line)}`, tag: ids });
      } else {
        plays.push({ names: value.split(/[\s,]+/), ids });
      }
    }
    stray.push(...[...tags].map(([at, ids]) => strayTag(file, lineAt(css, at), ids)));
  }
  return {
    motions,
    stray,
    shared: frames.map((f) => ({ ...f, name: `@keyframes ${f.name}`, uses: plays.filter((p) => p.names.includes(f.name)).flatMap((p) => p.ids) })),
  };
}

// quiet are the parts of motion that move nothing by themselves. Every
// other use of the library is a motion: motion.div, useAnimate, …
const quiet = new Set(['AnimatePresence', 'HTMLMotionProps', 'MotionGlobalConfig', 'cubicBezier', 'processFrame', 'useIsPresent', 'useMotionValue']);
const isMotionLib = (n: ts.Node | undefined) => n !== undefined && ts.isStringLiteralLike(n) && /^(?:framer-)?motion(?:$|\/)/.test(n.text);

// styleKey is a style that makes something move, as code writes it.
const styleKey = /^(?:webkit)?(?:transition|animation(?:name)?$)/i;
// cssText is CSS in a string that does.
const cssText = /@keyframes|(?<![\w-])(?:transition|animation)[a-z-]*\s*:/;

// accessed is the name read from an object: el.animate, el['animate'].
function accessed(n: ts.Node): string {
  if (ts.isPropertyAccessExpression(n)) {
    return n.name.text;
  }
  return ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) ? n.argumentExpression.text : '';
}

// uses: a node is this name in use, not a property or a declaration
// called the same, nor the closing tag of an element.
function uses(n: ts.Node, name: string): boolean {
  if (!ts.isIdentifier(n) || n.text !== name || accessed(n.parent) === name) {
    return false;
  }
  const { parent } = n;
  const named =
    ts.isJsxAttribute(parent) || ts.isPropertyAssignment(parent) || ts.isFunctionDeclaration(parent) || ts.isVariableDeclaration(parent);
  return !(named && parent.name === n) && !ts.isJsxClosingElement(parent) && !ts.isJsxClosingElement(parent.parent);
}

// motionAt says what motion a node starts, if any. libs are the file's
// own names for the parts of motion that move something.
// eslint-disable-next-line complexity -- one flat list of the ways code can start a motion
function motionAt(n: ts.Node, libs: Set<string>): string | undefined {
  const name = accessed(n);
  if (name === 'animate' || name === 'startViewTransition') {
    return name;
  }
  if ((ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) && styleKey.test(name) && /(?:^|\.)style$/.test(n.expression.getText())) {
    return `style ${name}`;
  }
  if (ts.isIdentifier(n) && libs.has(n.text) && uses(n, n.text)) {
    return n.text;
  }
  if (ts.isBindingElement(n) && ts.isObjectBindingPattern(n.parent) && (n.propertyName ?? n.name).getText() === 'animate') {
    return 'animate';
  }
  if (ts.isNewExpression(n) && /(?:^|\.)(?:Animation|KeyframeEffect)$/.test(n.expression.getText())) {
    return `new ${n.expression.getText()}`;
  }
  if (ts.isCallExpression(n)) {
    const [arg] = n.arguments;
    if (n.expression.getText() === 'animate' || (n.expression.kind === ts.SyntaxKind.ImportKeyword && isMotionLib(arg))) {
      return `${n.expression.getText()}()`;
    }
    if (accessed(n.expression) === 'setProperty' && arg && ts.isStringLiteralLike(arg) && moves.test(arg.text)) {
      return `style ${arg.text}`;
    }
  }
  if (ts.isExportDeclaration(n) && isMotionLib(n.moduleSpecifier)) {
    return 'export from motion';
  }
  // SVG's own animations.
  if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && /^(?:animate(?:Motion|Transform)?|set)$/.test(n.tagName.getText())) {
    return `<${n.tagName.getText()}>`;
  }
  if (ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n)) {
    const key = ts.isStringLiteralLike(n.name) ? n.name.text : n.name.getText();
    const value = ts.isPropertyAssignment(n) ? n.initializer : n.name;
    // An object is motion's own transition, on an element seen anyway.
    if (!styleKey.test(key) || ts.isObjectLiteralExpression(value)) {
      return undefined;
    }
    // The setting is called animation too; a style holds a time.
    const inStyle = ts.findAncestor(n, (p) => ts.isJsxAttribute(p) && p.name.getText() === 'style');
    return key !== 'animation' || inStyle || /[\d}]m?s\b|var\(--/.test(value.getText()) ? `style ${key}` : undefined;
  }
  if ((ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n) || ts.isJsxText(n)) && cssText.test(n.text)) {
    return 'CSS in a string';
  }
  return undefined;
}

// walk visits every node but types.
function walk(n: ts.Node, visit: (n: ts.Node) => void) {
  if (!ts.isTypeNode(n)) {
    visit(n);
    ts.forEachChild(n, (c) => {
      walk(c, visit);
    });
  }
}

// libNames are a file's own names for what it imports from motion.
function libNames(src: ts.SourceFile): Set<string> {
  const names = src.statements.flatMap((s) => {
    if (!ts.isImportDeclaration(s) || !isMotionLib(s.moduleSpecifier)) {
      return [];
    }
    const bound = s.importClause?.namedBindings;
    const named = bound && ts.isNamedImports(bound) ? bound.elements.filter((e) => !quiet.has((e.propertyName ?? e.name).text)) : [];
    return [s.importClause?.name, bound && ts.isNamespaceImport(bound) ? bound.name : undefined, ...named.map((e) => e.name)];
  });
  return new Set(names.flatMap((n) => (n ? [n.text] : [])));
}

// functionName is the function a node is in: its nearest one with a name.
function functionName(n: ts.Node): string | undefined {
  const f = ts.findAncestor(
    n,
    (p) => (ts.isFunctionDeclaration(p) && p.name !== undefined) || (ts.isVariableDeclaration(p) && p.initializer !== undefined && ts.isFunctionLike(p.initializer)),
  );
  return f && (ts.isFunctionDeclaration(f) || ts.isVariableDeclaration(f)) ? f.name?.getText() : undefined;
}

// usesShared: a node uses a shared function. Under a new name its uses
// would hide, so an import that renames it counts, and no other does.
const usesShared = (n: ts.Node, name: string) =>
  uses(n, name) && (!(ts.isImportSpecifier(n.parent) || ts.isExportSpecifier(n.parent)) || n.parent.propertyName === n);

// mayMove: a file without any of these words starts no motion, so it
// needs no parsing: that is most of them.
const mayMove = /animat|transition|motion|keyframe|<set\b/i;

// scanCode reads the TypeScript. A function whose tag lists several ids
// is shared: each use of it is a motion too, with a tag of its own.
function scanCode(files: [string, string][]): Scan {
  const parsed = files.map(([file, text]) => {
    let src: ts.SourceFile | undefined;
    const parse = () => (src ??= ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
    const tags = new Map<number, string[]>();
    text.split('\n').forEach((l, i) => {
      // The comment stands alone on its line, but for a ternary's sign.
      const comment = /^\s*(?:[?:] )?(?:\/\/(.*)|\{\/\*(.*)\*\/\})$/.exec(l);
      const ids = idsOf(comment?.[1] ?? comment?.[2] ?? '');
      if (ids.length > 0) {
        tags.set(i + 1, ids);
      }
    });
    return { file, text, parse, tags, used: new Set<number>() };
  });
  const motions = new Map<string, Motion>();
  const tagOf = new Map<string, { at: string; ids: Set<string> }>();
  const usesOf = new Map<string, Set<string>>();
  const loose: Scan['shared'] = [];

  const add = (p: (typeof parsed)[number], n: ts.Node, what: string): string[] => {
    const line = p.parse().getLineAndCharacterOfPosition(n.getStart()).line + 1;
    const ids = p.tags.get(line - 1) ?? [];
    p.used.add(line - 1);
    const at = `${p.file}:${String(line)}`;
    const transition = what.startsWith('style ') && isTransition.test(what.slice(6));
    motions.set(`${at} ${String(transition)}`, { file: p.file, line, what, transition, ids });
    if (ids.length > 1 && !transition) {
      const name = functionName(n);
      if (name === undefined) {
        loose.push({ name: what, at, tag: ids, uses: [] });
      } else {
        const known = tagOf.get(name) ?? { at, ids: new Set() };
        ids.forEach((id) => known.ids.add(id));
        tagOf.set(name, known);
      }
    }
    return ids;
  };

  for (const p of parsed.filter((f) => mayMove.test(f.text))) {
    const libs = libNames(p.parse());
    for (const s of p.parse().statements.filter((st) => !ts.isImportDeclaration(st))) {
      walk(s, (n) => {
        const what = motionAt(n, libs);
        if (what !== undefined) {
          add(p, n, what);
        }
      });
    }
  }
  // A Map's loop also sees the names it gets on the way: a use whose own
  // tag lists several ids makes the function around it shared.
  for (const name of tagOf.keys()) {
    const uses = new Set<string>();
    for (const p of parsed.filter((f) => f.text.includes(name))) {
      walk(p.parse(), (n) => {
        if (usesShared(n, name)) {
          add(p, n, name).forEach((id) => uses.add(id));
        }
      });
    }
    usesOf.set(name, uses);
  }
  return {
    motions: [...motions.values()],
    stray: parsed.flatMap((p) => [...p.tags].flatMap(([line, ids]) => (p.used.has(line) ? [] : [strayTag(p.file, line, ids)]))),
    shared: [...loose, ...[...tagOf].map(([name, { at, ids }]) => ({ name, at, tag: [...ids], uses: [...(usesOf.get(name) ?? [])] }))],
  };
}

const rowsOf = (md: string) => (md.split('## Inventory')[1]?.split('\n## ')[0] ?? '').split('\n').filter((l) => l.startsWith('|'));
const cellsOf = (row: string) => row.split(' | ').map((c) => c.replace(/^\| |\|\s*$/g, '').trim());

// inventoryFaults compares the code's tags with the table of a page.
// Files are paths from src/, as the Code column writes them.
function inventoryFaults(sources: Record<string, string>, md: string): string[] {
  const files = Object.entries(sources);
  const scans = [scanCss(files.filter(([file]) => file.endsWith('.css'))), scanCode(files.filter(([file]) => !file.endsWith('.css')))];
  const motions = scans.flatMap((s) => s.motions);
  const shared = scans.flatMap((s) => s.shared);
  const [head = '', , ...rows] = rowsOf(md);
  const codeAt = cellsOf(head).indexOf('Code');
  const listed = rows.map((r) => ({
    id: /^`([a-z-]+)`$/.exec(cellsOf(r)[0] ?? '')?.[1] ?? '',
    code: [...(cellsOf(r).at(codeAt) ?? '').matchAll(/`([\w./-]+\.(?:css|tsx?))`/g)].map(([, file = '']) => file),
  }));
  const holds = new Map<string, Set<string>>();
  for (const { file, ids } of motions) {
    for (const id of ids.filter((i) => i !== 'pointer')) {
      holds.set(id, (holds.get(id) ?? new Set()).add(file));
    }
  }
  const same = (a: string[], b: string[]) => new Set(a).symmetricDifference(new Set(b)).size === 0;
  const names = listed.map((r) => r.id);
  return [
    ...motions.flatMap((m) => {
      const at = `${m.file}:${String(m.line)}: ${m.what}`;
      return m.ids.length === 0 ? [`${at} has no tag`] : m.ids.includes('pointer') && !m.transition ? [`${at} is no transition, so not "pointer"`] : [];
    }),
    ...scans.flatMap((s) => s.stray),
    ...shared.flatMap((s, i) => [
      ...(same(s.tag, s.uses) ? [] : [`${s.at}: ${s.name} is tagged ${s.tag.join(', ') || 'nothing'}, but used by ${[...new Set(s.uses)].join(', ') || 'nothing'}`]),
      ...(shared.findIndex((o) => o.name === s.name) < i && s.name.startsWith('@') ? [`${s.at}: ${s.name} is written twice`] : []),
    ]),
    ...names.flatMap((id, i) => (names.indexOf(id) < i ? [`${id} has two rows`] : [])),
    ...[...holds].flatMap(([id, at]) => {
      const row = listed.find((r) => r.id === id);
      return row ? [...at].flatMap((file) => (row.code.includes(file) ? [] : [`${id}: its Code column does not name ${file}`])) : [`${id} has no row (${[...at].join(', ')})`];
    }),
    ...listed.flatMap((r) => [
      ...(holds.has(r.id) ? [] : [`${r.id}: a row, but no tag in the code`]),
      ...r.code.flatMap((file) => (file in sources ? [] : [`${r.id}: no file ${file}`])),
    ]),
  ];
}

describe('animation inventory', () => {
  const globbed = import.meta.glob<string>(['./**/*.{ts,tsx,css}', '../site/**/*.{ts,tsx,css}', '!../**/*.test.ts', '!./**/*.d.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const sources = Object.fromEntries(Object.entries(globbed).map(([file, text]) => [file.replace(/^\.\.?\//, ''), text]));
  // Read here, as contract.test.ts does: 0.4 s, but over a test's limit
  // of 5 s on a Mac that is very busy.
  const found = inventoryFaults(sources, doc);

  it('says of every row what it does when calm (37.16)', () => {
    const [head = '', , ...rows] = rowsOf(doc);
    const at = cellsOf(head).indexOf('When calm');
    expect(at).toBeGreaterThan(0);
    expect(rows.filter((r) => !cellsOf(r).at(at))).toEqual([]);
  });

  it('asks for calm in one place: motionPref.ts, and data-calm in the CSS (37.16)', () => {
    const asks = Object.entries(sources).filter(([, text]) => text.includes('prefers-reduced-motion'));
    expect(asks.map(([file]) => file)).toEqual(['motionPref.ts']);
  });

  it('has a tag on every motion in the code, and a row in Animations.md that names its files (37.18)', () => {
    expect(Object.keys(sources)).toEqual(expect.arrayContaining(['App.tsx', 'screens/MainMenu.tsx', 'site/site.css']));
    expect(found).toEqual([]);
  });
});

// A small world with a right inventory. Each case adds what the test
// must refuse: those the review planted (FR-39), and one of each kind.
describe('inventoryFaults', () => {
  const page = (rows: string) => `## Inventory\n\n| ID | Code | When calm |\n|---|---|---|\n${rows}`;
  const table = '| `pop` | `a.tsx` (`Pop`) | None. |\n| `glow` | `a.css`, `b.css` | Still. |\n| `aura` | `a.css`, `b.css` | Still. |';
  const world = {
    'a.tsx': `import { motion } from 'motion/react';
// anim: pop
const Pop = () => <motion.div animate={{ x: 1, transition: { duration: 1 } }} />;
// anim: pop
el.animate([], 1);`,
    'a.css': `/* anim: glow, aura */
@keyframes breathe { to { opacity: 0; } }
.a { /* anim: glow */
  animation: breathe 1s; }`,
    'b.css': `.b { /* anim: aura */
  animation-name:
    breathe; }
.b:hover { transition: none; }`,
  };
  const faults = (more: Record<string, string>, rows = table) => inventoryFaults({ ...world, ...more }, page(rows));

  it('takes a world whose tags and rows agree', () => {
    expect(faults({})).toEqual([]);
  });

  it.each([
    ['useAnimate', "import { useAnimate } from 'motion/react';\nconst [ref, run] = useAnimate();", 'n.tsx:2: useAnimate has no tag'],
    ['a part of motion under another name', "import { useSpring as soft } from 'motion/react';\nconst x = soft(0);", 'n.tsx:2: soft has no tag'],
    ['all of motion under one name', "import * as M from 'motion/react';\nconst X = () => <M.motion.i />;", 'n.tsx:2: M has no tag'],
    ['motion passed on', "export { motion } from 'motion/react';", 'n.tsx:1: export from motion has no tag'],
    ['motion loaded later', "const m = import('motion');", 'n.tsx:1: import() has no tag'],
    ['a motion element over several lines', "import { motion } from 'motion/react';\nconst X = () => (\n  <motion.li\n    layout\n  />\n);", 'n.tsx:3: motion has no tag'],
    ['animate()', 'animate(el, { x: 1 });', 'n.tsx:1: animate() has no tag'],
    ['.animate over several lines', 'el\n  .querySelector(a)\n  ?.animate(\n    [], 1);', 'n.tsx:1: animate has no tag'],
    ["el['animate']", "el['animate']([], 1);", 'n.tsx:1: animate has no tag'],
    ['animate taken out of an element', 'const { animate: go } = el;', 'n.tsx:1: animate has no tag'],
    ['new Animation', 'new Animation(effect).play();', 'n.tsx:1: new Animation has no tag'],
    ['a view transition', 'document.startViewTransition(go);', 'n.tsx:1: startViewTransition has no tag'],
    ['an SVG animation', 'const X = () => <animate attributeName="r" />;', 'n.tsx:1: <animate> has no tag'],
    ['a transition in a style prop', "const X = () => <div style={{ transition: 'transform 2s' }} />;", 'n.tsx:1: style transition has no tag'],
    ['an animation in a style object', "const s = { animation: 'breathe 1s' };", 'n.tsx:1: style animation has no tag'],
    ['a transition set on an element', "el.style.transition = 'translate 1s';", 'n.tsx:1: style transition has no tag'],
    ['a transition set by its name', "el.style.setProperty('transition', x);", 'n.tsx:1: style transition has no tag'],
    ['a transition in CSS text', 'el.style.cssText = `top: ${y}px; transition: top 1s`;', 'n.tsx:1: CSS in a string has no tag'],
    ['a tag in a longer comment', '// It marches (anim: pop).\nel.animate([], 1);', 'n.tsx:2: animate has no tag'],
    ['a tag in a string', "const a = '// anim: pop';\nel.animate([], 1);", 'n.tsx:2: animate has no tag'],
    ['a tag two lines up', '// anim: pop\n\nel.animate([], 1);', 'n.tsx:3: animate has no tag'],
  ])('refuses %s with no tag', (_, code, fault) => {
    expect(faults({ 'n.tsx': code })).toContain(fault);
  });

  it.each([
    ['a transition', '.n { transition: transform 2s; }', 'n.css:1: transition has no tag'],
    ['a transition with its value on its own lines', '.n {\n  transition :\n    top 1s,\n    left 1s\n}', 'n.css:2: transition has no tag'],
    ['a transition with only a time', '.n { transition-duration: 2s; }', 'n.css:1: transition-duration has no tag'],
    ['an animation', '.n { animation: spin 1s; }', 'n.css:1: animation has no tag'],
    ['keyframes', '@keyframes spin { to { rotate: 1turn; } }', 'n.css:1: @keyframes spin has no tag'],
    ['a second motion under one tag', '/* anim: pop */\n@keyframes spin {}\n.n { transition: top 1s; }', 'n.css:3: transition has no tag'],
  ])('refuses %s with no tag in the CSS', (_, css, fault) => {
    expect(faults({ 'n.css': css })).toContain(fault);
  });

  it('reads no motion in comments, types, the speed setting, or "none"', () => {
    const code = `// el.animate([]); transition: top 1s
import { AnimatePresence, type HTMLMotionProps } from 'motion/react';
const settings = { animation: 'normal' };
type T = typeof motion;
const X = (p: HTMLMotionProps<'li'>) => <AnimatePresence>{p.children}</AnimatePresence>;`;
    expect(faults({ 'n.tsx': code, 'n.css': '/* transition: top 1s; */\n.n { transition: none; animation: none !important; will-change: transform; }' })).toEqual([]);
  });

  it('takes "pointer" for a transition only, and wants no row for it', () => {
    expect(faults({ 'n.css': '.n { /* anim: pointer */\n  transition: top 1s; }' })).toEqual([]);
    expect(faults({ 'n.tsx': '// anim: pointer\nel.animate([], 1);' })).toEqual(['n.tsx:2: animate is no transition, so not "pointer"']);
  });

  it('refuses the id of a motion elsewhere, by the Code column', () => {
    expect(faults({ 'n.tsx': '// anim: glow\nel.animate([], 1);' })).toEqual(['glow: its Code column does not name n.tsx']);
  });

  it('refuses a tag with no row, a row with no tag, a double row, and a file that is not there', () => {
    expect(faults({ 'n.tsx': '// anim: new\nel.animate([], 1);' })).toEqual(['new has no row (n.tsx)']);
    expect(faults({}, `${table}\n| \`old\` | \`a.css\`, \`gone.ts\` | None. |`)).toEqual(['old: a row, but no tag in the code', 'old: no file gone.ts']);
    expect(faults({}, `${table}\n| \`pop\` | \`a.tsx\` | None. |`)).toEqual(['pop has two rows']);
  });

  it('refuses a tag above no motion', () => {
    expect(faults({ 'n.tsx': '// anim: pop\nstop();', 'n.css': '/* anim: glow */\n.n { top: 0; }' })).toEqual([
      'n.css:1: "anim: glow" is above no motion',
      'n.tsx:1: "anim: pop" is above no motion',
    ]);
  });

  it('wants the id of each use of shared keyframes in their tag', () => {
    expect(faults({ 'a.css': `${world['a.css']}\n.n { /* anim: pop */\n  animation: 1s breathe; }` }, table.replace('`a.tsx`', '`a.tsx`, `a.css`'))).toEqual([
      'a.css:2: @keyframes breathe is tagged glow, aura, but used by glow, pop, aura',
    ]);
    expect(faults({ 'n.css': '/* anim: glow, aura */\n@keyframes breathe {}' })).toContain('n.css:2: @keyframes breathe is written twice');
  });

  it("does not take a prop for motion's animate()", () => {
    const code = "import { animate } from 'motion';\nconst X = () => <Y animate={1} />;\n// anim: pop\nanimate(el, 1);";
    expect(faults({ 'n.tsx': code }, table.replace('`a.tsx`', '`a.tsx`, `n.tsx`'))).toEqual([]);
  });

  it('wants a tag on each use of a shared function, and its id in the function', () => {
    const rows = `${table}\n| \`one\` | \`g.ts\`, \`n.tsx\` | None. |\n| \`two\` | \`g.ts\`, \`n.tsx\` | None. |`;
    const g = 'export function grow(el) {\n  // anim: one, two\n  return el.animate([], 1);\n}\nexport const useGrow = () => {\n  // anim: one, two\n  grow(ref);\n};';
    const one = "import { grow, useGrow } from './g';\n// anim: one\nuseGrow();\n";
    expect(faults({ 'g.ts': g, 'n.tsx': `${one}// anim: two\nuseGrow();` }, rows)).toEqual([]);
    expect(faults({ 'g.ts': g, 'n.tsx': `${one}useGrow();` }, rows)).toEqual(['n.tsx:4: useGrow has no tag', 'g.ts:7: useGrow is tagged one, two, but used by one']);
    expect(faults({ 'g.ts': g, 'n.tsx': `${one}// anim: two\nuseGrow();`, 'm.ts': "import { useGrow as go } from './g';" }, rows)).toEqual(['m.ts:1: useGrow has no tag']);
    expect(faults({ 'g.ts': g, 'n.tsx': `${one}// anim: two\nuseGrow();\n// anim: pop\nuseGrow();` }, rows.replace('`a.tsx`', '`a.tsx`, `n.tsx`'))).toEqual([
      'g.ts:7: useGrow is tagged one, two, but used by one, two, pop',
    ]);
  });
});
