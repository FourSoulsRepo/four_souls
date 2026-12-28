import { beforeEach, describe, expect, it } from 'vitest';
import doc from '../../docs/wiki/Animations.md?raw';
import { arrivedBy, claim, claimDeal, claimEffect, claimed, clashes, dealKey, forgetClaims, nextBeat, resetClaims } from './animations';
import type { Effect } from './playback';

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

describe('animation inventory', () => {
  const sources = import.meta.glob<string>(['./**/*.{ts,tsx,css}', '!./**/*.test.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const site = /@keyframes|\.animate\(|<motion\./;
  // A motion several animations share lists each of them (37.15).
  const tag = /anim: ([a-z, -]+)/;

  function codeIds(): { ids: Set<string>; untagged: string[] } {
    const ids = new Set<string>();
    const untagged: string[] = [];
    for (const [file, text] of Object.entries(sources)) {
      const lines = text.split('\n');
      lines.forEach((line, i) => {
        if (!site.test(line)) {
          return;
        }
        const m = tag.exec(lines[i - 1] ?? '');
        if (m?.[1]) {
          for (const id of m[1].split(',')) {
            ids.add(id.trim());
          }
        } else {
          untagged.push(`${file}:${String(i + 1)}`);
        }
      });
    }
    return { ids, untagged };
  }

  // docIds are the ids in the first column of the inventory table.
  function docIds(): Set<string> {
    const table = doc.split('## Inventory')[1]?.split('\n## ')[0] ?? '';
    return new Set([...table.matchAll(/^\| `([a-z-]+)` \|/gm)].map(([, id = '']) => id));
  }

  it('says of every row what it does when calm (37.16)', () => {
    const table = doc.split('## Inventory')[1]?.split('\n## ')[0] ?? '';
    const [head = '', , ...rows] = table.split('\n').filter((l) => l.startsWith('|'));
    const cells = (row: string) => row.split(' | ').map((c) => c.replace(/\|\s*$/, '').trim());
    const at = cells(head).indexOf('When calm');
    expect(at).toBeGreaterThan(0);
    expect(rows.filter((r) => !cells(r).at(at))).toEqual([]);
  });

  it('asks for calm in one place: motionPref.ts, and data-calm in the CSS (37.16)', () => {
    const asks = Object.entries(sources).filter(([, text]) => text.includes('prefers-reduced-motion'));
    expect(asks.map(([file]) => file)).toEqual(['./motionPref.ts']);
  });

  it('tags every animation in the code', () => {
    expect(codeIds().untagged).toEqual([]);
  });

  it('lists every tagged animation in Animations.md, and no other', () => {
    expect([...docIds()].sort()).toEqual([...codeIds().ids].sort());
  });
});
