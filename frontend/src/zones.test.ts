import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  anyObjectSelector,
  challengeTimerZone,
  deckZone,
  discardZone,
  findCharacter,
  findStackRow,
  findZone,
  firstZone,
  handZone,
  keptZone,
  minionsZone,
  objectZone,
  parseZone,
  playedZone,
  playerZone,
  presentZone,
  rowSlotZone,
  stackPanelZone,
  stackSourceZone,
  stackZone,
  zoneBox,
  zoneCenter,
  zoneSelector,
} from './zones';

// The names are a contract with the e2e tests, which spell them out.
const names: [string, string][] = [
  [objectZone(12), 'obj-12'],
  [playerZone(0), 'player-0'],
  [handZone(3), 'hand-3'],
  [stackZone(7), 'stack-7'],
  [stackSourceZone(7), 'stack-src-7'],
  [playedZone(7), 'played-7'],
  [keptZone(2), 'choice-kept-2'],
  [deckZone('loot'), 'deck-loot'],
  [discardZone('monster'), 'discard-monster'],
  [rowSlotZone('shop', 1), 'shop-slot-1'],
  [presentZone('gold'), 'present-gold'],
  [stackPanelZone, 'stack'],
  [minionsZone, 'minions'],
  [challengeTimerZone, 'challenge-timer'],
];

describe('zone names', () => {
  it('builds each name', () => {
    for (const [built, name] of names) {
      expect(built).toBe(name);
    }
  });

  it('uses only characters a selector takes as they are', () => {
    for (const [built] of names) {
      expect(built).toMatch(/^[a-z0-9-]+$/);
    }
  });
});

describe('parseZone', () => {
  it('reads back every zone with a number', () => {
    expect(parseZone(objectZone(12))).toEqual({ kind: 'object', id: 12 });
    expect(parseZone(playerZone(0))).toEqual({ kind: 'player', id: 0 });
    expect(parseZone(handZone(3))).toEqual({ kind: 'hand', id: 3 });
    expect(parseZone(stackZone(7))).toEqual({ kind: 'stack', id: 7 });
    expect(parseZone(stackSourceZone(7))).toEqual({ kind: 'stackSource', id: 7 });
    expect(parseZone(playedZone(7))).toEqual({ kind: 'played', id: 7 });
    expect(parseZone(keptZone(2))).toEqual({ kind: 'kept', id: 2 });
  });

  it('reads back a deck', () => {
    expect(parseZone(deckZone('loot'))).toEqual({ kind: 'deck', deck: 'loot' });
  });

  it('gives nothing for the zones only effects use, and for no zone', () => {
    const rest = [discardZone('loot'), rowSlotZone('shop', 1), presentZone('gold'), stackPanelZone, minionsZone, challengeTimerZone];
    for (const z of [...rest, '', 'obj-', 'obj-x', 'obj-1x', 'xobj-1', 'deck-', 'constructor-1']) {
      expect(parseZone(z), z).toBeUndefined();
    }
  });
});

// Fake is an element at a zone; inside maps a selector to a child.
class Fake {
  dataset: { zone: string };
  private at: DOMRect;
  private inside: Map<string, Fake>;
  constructor(zone: string, at: Partial<DOMRect> = {}, inside: Record<string, Fake> = {}) {
    this.dataset = { zone };
    this.at = at as DOMRect;
    this.inside = new Map(Object.entries(inside));
  }
  querySelector(sel: string): Fake | null {
    return this.inside.get(sel) ?? null;
  }
  getBoundingClientRect(): DOMRect {
    return this.at;
  }
}

// page is a document with these elements, by selector.
function page(els: Record<string, Fake>): void {
  const all = new Map(Object.entries(els));
  vi.stubGlobal('document', { querySelector: (sel: string) => all.get(sel) ?? null });
}

describe('finding a zone', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('selects by data-zone', () => {
    expect(zoneSelector(objectZone(5))).toBe('[data-zone="obj-5"]');
    expect(anyObjectSelector).toBe('[data-zone^="obj-"]');
  });

  it('finds one zone, or the first of several on screen', () => {
    const hand = new Fake('hand-1');
    const area = new Fake('player-1');
    page({ '[data-zone="hand-1"]': hand, '[data-zone="player-1"]': area });
    expect(findZone(handZone(1))).toBe(hand);
    expect(findZone(objectZone(1))).toBeNull();
    expect(firstZone([objectZone(1), playerZone(1), handZone(1)])).toBe(area);
    expect(firstZone([objectZone(1)])).toBeNull();
    expect(firstZone([])).toBeNull();
  });

  it('finds a character by its player and a stack row by its item', () => {
    const character = new Fake('obj-4');
    const row = new Fake('stack-src-9');
    page({ '[data-player="2"]': character, '[data-stack="6"]': row });
    expect(findCharacter(2)).toBe(character);
    expect(findCharacter(1)).toBeNull();
    expect(findStackRow(6)).toBe(row);
    expect(findStackRow(5)).toBeNull();
  });

  it("gives a zone's box and centre", () => {
    const box = { left: 10, top: 20, width: 80, height: 112 };
    page({ '[data-zone="obj-1"]': new Fake('obj-1', box, { '.card': new Fake('') }) });
    expect(zoneBox([objectZone(2), objectZone(1)])).toBe(box);
    expect(zoneCenter([objectZone(1)])).toEqual({ x: 50, y: 76 });
    expect(zoneBox([objectZone(2)])).toBeNull();
    expect(zoneCenter([objectZone(2)])).toBeNull();
  });

  it('takes the card of the large played card, not its caption (15.74)', () => {
    const card = { left: 0, top: 30, width: 100, height: 140 };
    const whole = { left: 0, top: 0, width: 100, height: 170 };
    page({ '[data-zone="played-3"]': new Fake('played-3', whole, { '.card': new Fake('', card) }), '[data-zone="played-4"]': new Fake('played-4', whole) });
    expect(zoneBox([playedZone(3)])).toBe(card);
    expect(zoneBox([playedZone(4)])).toBe(whole);
  });
});
