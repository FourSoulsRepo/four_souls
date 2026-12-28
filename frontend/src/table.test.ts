import { describe, expect, it } from 'vitest';
import { Role, type CardView, type GameView, type PlayerView } from './protocol';
import { playerOf, seatPositions, soulCards, soulSlots, zeroSouls } from './table';

describe('playerOf', () => {
  it('finds a player by the seat, and nobody at -1', () => {
    const view = { players: [{ id: 0 }, { id: 1 }] } as GameView;
    expect(playerOf(view, 1)).toBe(view.players[1]);
    expect(playerOf(view, -1)).toBeUndefined();
  });
});

describe('seatPositions', () => {
  it('puts the viewer at the bottom and the other player on top', () => {
    expect(seatPositions(2, 1)).toEqual([
      { position: 'bottom', player: 1 },
      { position: 'top', player: 0 },
    ]);
  });

  it('seats three players left and right, in turn order', () => {
    expect(seatPositions(3, 2)).toEqual([
      { position: 'bottom', player: 2 },
      { position: 'left', player: 0 },
      { position: 'right', player: 1 },
    ]);
  });

  it('turns a three-player table to each seat, as a replay does (4.10)', () => {
    const at = (you: number) => seatPositions(3, you).map((p) => `${p.position}:${String(p.player)}`);
    expect(at(0)).toEqual(['bottom:0', 'left:1', 'right:2']);
    expect(at(1)).toEqual(['bottom:1', 'left:2', 'right:0']);
    expect(at(2)).toEqual(['bottom:2', 'left:0', 'right:1']);
  });

  it('seats four players left, top, right', () => {
    expect(seatPositions(4, 1).map((p) => `${p.position}:${String(p.player)}`)).toEqual([
      'bottom:1',
      'left:2',
      'top:3',
      'right:0',
    ]);
  });
});

describe('soulSlots', () => {
  it('fills one slot per soul, the rest left to win', () => {
    expect(soulSlots(0, 4)).toEqual([false, false, false, false]);
    expect(soulSlots(2, 4)).toEqual([true, true, false, false]);
  });

  it('takes its length from the win target', () => {
    expect(soulSlots(1, 6)).toHaveLength(6);
  });

  it('needs four souls when the view has no target', () => {
    expect(soulSlots(1)).toEqual([true, false, false, false]);
  });

  it('adds filled slots past the target', () => {
    expect(soulSlots(5, 4)).toEqual([true, true, true, true, true]);
  });
});

describe('soulCards', () => {
  const card = (id: number, role: number, souls?: number): CardView => ({ id, card: `c${String(id)}`, role, charged: false, souls });
  const player = (character: CardView, inPlay: CardView[]) => ({ id: 0, character, in_play: inPlay }) as unknown as PlayerView;
  const ids = (cards: CardView[]) => cards.map((c) => c.id);

  it('ties one crystal to each soul card, in order', () => {
    const p = player(card(1, Role.character), [card(2, Role.soul, 1), card(3, Role.item), card(4, Role.soul, 1)]);
    expect(ids(soulCards(p))).toEqual([2, 4]);
  });

  it('ties both crystals of a two-soul card to it', () => {
    const p = player(card(1, Role.character), [card(2, Role.soul, 2), card(3, Role.soul, 1)]);
    expect(ids(soulCards(p))).toEqual([2, 2, 3]);
  });

  it("puts a character's own soul value first", () => {
    const p = player(card(1, Role.character, 1), [card(2, Role.soul, 1)]);
    expect(ids(soulCards(p))).toEqual([1, 2]);
  });

  it('counts one soul when the view has no worth', () => {
    const p = player(card(1, Role.character), [card(2, Role.soul)]);
    expect(ids(soulCards(p))).toEqual([2]);
  });

  it('has none without souls', () => {
    expect(soulCards(player(card(1, Role.character), []))).toEqual([]);
  });

  // Owner decision 19.269: a soul worth 0 never counts toward the win.
  it('gives a soul worth 0 no filled crystal', () => {
    const p = player(card(1, Role.character), [card(2, Role.soul, 1), { ...card(3, Role.soul), zero_souls: true }]);
    expect(ids(soulCards(p))).toEqual([2]);
  });
});

describe('zeroSouls', () => {
  const card = (id: number, role: number, souls?: number): CardView => ({ id, card: `c${String(id)}`, role, charged: false, souls });
  const player = (character: CardView, inPlay: CardView[]) => ({ id: 0, character, in_play: inPlay }) as unknown as PlayerView;

  // Owner decision 19.269: a soul worth 0 is one more crystal, grey and empty.
  it('lists each soul worth 0', () => {
    const zero = { ...card(3, Role.soul), zero_souls: true };
    expect(zeroSouls(player(card(1, Role.character), [card(2, Role.soul, 1), zero, card(4, Role.item)]))).toEqual([zero]);
  });

  // An old view has no zero_souls; its soul still counts 1 (records play forever).
  it('lists none in an old view without the field', () => {
    const p = player(card(1, Role.character), [card(2, Role.soul)]);
    expect(zeroSouls(p)).toEqual([]);
    expect(soulCards(p).map((c) => c.id)).toEqual([2]);
  });
});
