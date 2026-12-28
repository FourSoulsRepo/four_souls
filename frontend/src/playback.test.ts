import { describe, expect, it, vi } from 'vitest';
import type { CardInfo } from './cards';
import { catchUp, chargedIn, createPlayback, effectsFor, hpOf, playedEnds, scaleFor, seenBefore, shopSlot, slotZone, weightOf, type Death, type Effect } from './playback';
import type { GameEvent, GameView, Update } from './protocol';

const ctx = {
  card: (ref: string): CardInfo | undefined =>
    ref === 'cain'
      ? { ref, set: 'b2', type: 'Character Card', name: 'Cain', effects: [], footnotes: [], stats: [], rewards: [], image: '' }
      : undefined,
  name: (p: number) => ['Ann', 'Bo'].at(p) ?? '?',
  character: (p: number) => (p === 1 ? 31 : undefined),
  slot: (id: number) => (id === 50 ? 'monster-slot-1' : undefined),
  before: (): string | undefined => undefined,
  shopBefore: (): Death | undefined => undefined,
  bonusBefore: (): Death | undefined => undefined,
  diedAt: new Map<number, Death>(),
  seen: (card: string) => card === 'pin',
  roll: (stack: number) => (stack === 7 ? 2 : undefined),
  hpAfter: (e: GameEvent): number | undefined => (e.object === 42 ? 0 : undefined),
  charged: (p: number) => (p === 1 ? [31, 32] : []),
  you: 0,
  looking: (): boolean => false,
};

// monster knows every card as a monster (19.73).
const monster = (ref: string): CardInfo => ({ ref, set: 'b2', type: 'Monster Card', name: ref, effects: [], footnotes: [], stats: [], rewards: [], image: '' });

describe('effectsFor', () => {
  it('drops a kept top card or tucks it under; only the chooser sees its face (19.147)', () => {
    const own: GameEvent = { kind: 'top_choice', player: 0, object: 9, card: 'a_dime', private: true, text: 'loot deck bottom' };
    const other: GameEvent = { kind: 'top_choice', player: 1, private: true, text: 'monster deck top' };
    expect(effectsFor([own, other], ctx)).toEqual([
      { kind: 'tuck', deck: 'loot', cards: [{ card: 'a_dime', bottom: true }], tag: 'Bottom' },
      { kind: 'tuck', deck: 'monster', cards: [{ bottom: false }], tag: 'Top' },
    ]);
  });

  // Sack Head: "Look at the top card of a deck", the room deck too.
  it('tucks a looked-at room card at the room deck (37.9)', () => {
    const e = (where: string): GameEvent => ({ kind: 'top_choice', player: 1, private: true, text: `room deck ${where}` });
    expect(effectsFor([e('top'), e('bottom')], ctx)).toEqual([
      { kind: 'tuck', deck: 'room', cards: [{ bottom: false }], tag: 'Top' },
      { kind: 'tuck', deck: 'room', cards: [{ bottom: true }], tag: 'Bottom' },
    ]);
  });

  it("tucks a look's rest under its deck; the chooser's window flew them, so only the tag (19.147)", () => {
    const e: GameEvent = { kind: 'deck_bottom', player: -1, amount: 4, text: 'loot deck' };
    const backs = Array.from({ length: 4 }, () => ({ bottom: true }));
    expect(effectsFor([e], ctx)).toEqual([{ kind: 'tuck', deck: 'loot', cards: backs, tag: 'Bottom ×4' }]);
    const chooser = { ...ctx, looking: (deck: string) => deck === 'loot' };
    expect(effectsFor([e], chooser)).toEqual([{ kind: 'tuck', deck: 'loot', cards: [], tag: 'Bottom ×4' }]);
    expect(effectsFor([{ ...e, amount: 1, text: 'treasure deck' }], chooser)).toEqual([{ kind: 'tuck', deck: 'treasure', cards: [{ bottom: true }], tag: 'Bottom' }]);
    expect(weightOf({ kind: 'tuck', deck: 'loot', cards: [], tag: '' })).toBe('minor');
    expect(weightOf({ kind: 'tuck', deck: 'loot', cards: backs, tag: '' })).toBe('normal');
  });

  it('throws each first-player die, then names a tie or who goes first (15.43)', () => {
    const events: GameEvent[] = [
      { kind: 'dice_rolled', player: 1, amount: 2, text: 'first', label: { key: 'event.first_player_roll' } },
      { kind: 'first_roll_tied', player: -1, amount: 2, text: '0,1' },
    ];
    expect(effectsFor(events, ctx)).toEqual([
      { kind: 'dice', value: 2, label: 'first player roll', player: 1, thrown: true },
      { kind: 'banner', text: 'Tie at 2: You and Bo roll again', long: true },
    ]);
    expect(effectsFor([{ kind: 'first_player', player: 1, amount: 1 }], ctx)).toEqual([{ kind: 'banner', text: 'Bo goes first — rolled 1', long: true }]);
    expect(effectsFor([{ kind: 'first_player', player: 0, card: 'cain', text: 'character' }], ctx)).toEqual([
      { kind: 'banner', text: 'You go first — Cain', long: true },
    ]);
  });

  // Each card from the loot deck is drawn (18.7, 20.7): another
  // player's back only, the viewer's own with its face.
  it('draws looted cards from the loot deck to the hand', () => {
    const e: GameEvent = { kind: 'looted', player: 1, object: 9, private: true };
    expect(effectsFor([e, { ...e, object: 10 }], ctx)).toEqual([
      { kind: 'draw', from: ['deck-loot'], to: ['hand-1', 'player-1'], own: false, pace: 1 },
      { kind: 'draw', from: ['deck-loot'], to: ['hand-1', 'player-1'], own: false, pace: 1 },
    ]);
    const mine: GameEvent = { kind: 'looted', player: 0, object: 9, card: 'a_dime', private: true };
    expect(effectsFor([mine], ctx)).toEqual([{ kind: 'draw', from: ['deck-loot'], to: ['hand-0', 'player-0'], card: 'a_dime', own: true, pace: 1, object: 9 }]);
  });

  // A card taken from the loot discard is drawn the same way (18.7).
  it('draws a card looted from the discard', () => {
    const e: GameEvent = { kind: 'looted', player: 1, object: 9, card: 'a_dime', text: 'from the discard' };
    // It is public, so another player's shows its face (owner, 20.16).
    expect(effectsFor([e], ctx)).toEqual([{ kind: 'draw', from: ['discard-loot'], to: ['hand-1', 'player-1'], card: 'a_dime', own: false, pace: 1 }]);
  });

  // Draws 4 and on of one player in one update go faster (20.7).
  it('speeds up each player\'s draws from the fourth on', () => {
    const e = (player: number): GameEvent => ({ kind: 'looted', player, object: 9 });
    const paces = effectsFor([e(0), e(0), e(1), e(0), e(0), e(1)], ctx).map((x) => (x.kind === 'draw' ? Number(x.pace.toFixed(3)) : 0));
    expect(paces).toEqual([1, 1, 1, 1, 0.889, 1]);
  });

  // A spectator has no own draws (20.7).
  it('shows every draw as another player\'s to a spectator', () => {
    const e: GameEvent = { kind: 'looted', player: 0, object: 9 };
    expect(effectsFor([e], { ...ctx, you: -1 })).toMatchObject([{ kind: 'draw', own: false }]);
  });

  // Each gained treasure flies from its deck with its sound (18.9).
  it('flies each treasure from the treasure deck to the player', () => {
    const e: GameEvent = { kind: 'gained_treasure', player: 1, object: 60, card: 'the_d6' };
    const bought: GameEvent = { kind: 'purchased', player: 1, object: 61, card: 'the_d20', text: 'treasure deck' };
    expect(effectsFor([e, { ...e, object: 61, card: 'the_d20' }, bought], ctx)).toEqual([
      { kind: 'fly', from: ['deck-treasure'], to: ['player-1'], card: 'the_d6', back: 'treasure', sound: 'treasureGain', object: 60 },
      { kind: 'fly', from: ['deck-treasure'], to: ['player-1'], card: 'the_d20', back: 'treasure', sound: 'treasureGain', object: 61 },
    ]);
  });

  // A shop item flies from its slot, which shows empty meanwhile (18.9).
  it('flies a bought shop item from its slot to the player', () => {
    const e: GameEvent = { kind: 'purchased', player: 0, object: 70, card: 'the_d6' };
    const shopBefore = (ref: string) => (ref === 'the_d6' ? { zone: 'shop-slot-1', object: 44 } : undefined);
    expect(effectsFor([e], { ...ctx, shopBefore })).toEqual([
      { kind: 'fly', from: ['shop-slot-1'], to: ['player-0'], card: 'the_d6', back: 'treasure', lifts: 44, sound: 'treasureGain', object: 70 },
    ]);
  });

  // A trinket is loot, not treasure; a stolen item moves no card from a deck (18.9).
  it('keeps stolen and trinket items silent', () => {
    const events: GameEvent[] = [
      { kind: 'gained_treasure', player: 0, object: 81, prev: 30, card: 'the_d20', text: 'stolen' },
      { kind: 'gained_item', player: 0, object: 82, card: 'a_trinket' },
    ];
    expect(effectsFor(events, ctx)).toEqual([]);
  });

  // A starting item flies to its player, silent: from the chooser's
  // kept card, else from the treasure deck (20.22).
  it('flies a starting item from the kept card, silent', () => {
    const e: GameEvent = { kind: 'gained_treasure', player: 1, object: 80, card: 'the_d6', text: 'starting item' };
    expect(effectsFor([e], ctx)).toEqual([
      { kind: 'fly', from: ['choice-kept-1', 'deck-treasure'], to: ['player-1'], card: 'the_d6', back: 'treasure', start: true, object: 80 },
    ]);
  });

  it('flies a discarded card from where it was to its deck discard', () => {
    const e: GameEvent = { kind: 'discarded', player: -1, object: 12, prev: 7, card: 'cain' };
    expect(effectsFor([e], ctx)).toEqual([
      { kind: 'fly', from: ['obj-7', 'deck-character'], to: ['discard-character'], card: 'cain', back: 'character', object: 12 },
    ]);
  });

  it('rolls dice, pops counters, and names the turn', () => {
    const events: GameEvent[] = [
      { kind: 'dice_rolled', player: 0, amount: 5, label: { key: 'event.attack_roll' } },
      { kind: 'gained_cents', player: 0, amount: 3 },
      { kind: 'damage_pending', player: 1, amount: 2 },
      { kind: 'turn_started', player: 1, amount: 2 },
      { kind: 'passed_priority', player: 0 },
    ];
    expect(effectsFor(events, ctx)).toEqual([
      { kind: 'dice', value: 5, label: 'attack roll', player: 0, thrown: true },
      { kind: 'popup', at: ['player-0'], text: '+3¢', tone: 'good' },
      { kind: 'turn', text: "Bo's turn", own: false },
    ]);
  });

  it("starts a turn with its banner; the recharge readies the player's cards as it shows (20.8)", () => {
    const events: GameEvent[] = [
      { kind: 'turn_ended', player: 0 },
      { kind: 'turn_started', player: 1, amount: 2 },
      { kind: 'recharged', player: 1 },
      { kind: 'start_of_turn', player: 1 },
      { kind: 'looted', player: 1, object: 80 },
    ];
    expect(effectsFor(events, ctx)).toEqual([
      { kind: 'turn', text: "Bo's turn", own: false, charges: [31, 32] },
      { kind: 'draw', from: ['deck-loot'], to: ['hand-1', 'player-1'], own: false, pace: 1 },
    ]);
    // The viewer's own turn: its banner plays the turn-start sound.
    expect(effectsFor([{ kind: 'turn_started', player: 0, amount: 3 }], ctx)).toEqual([{ kind: 'turn', text: "Ann's turn", own: true }]);
    // A spectator's banner is never their own.
    expect(effectsFor([{ kind: 'turn_started', player: 0, amount: 3 }], { ...ctx, you: -1 })).toEqual([{ kind: 'turn', text: "Ann's turn", own: false }]);
  });

  it("shows another player's played loot card large, not the viewer's own (15.31)", () => {
    const events: GameEvent[] = [
      { kind: 'loot_played', player: 1, object: 70, card: 'bomb' },
      { kind: 'loot_played', player: 0, object: 71, card: 'a_penny' },
    ];
    expect(effectsFor(events, ctx)).toEqual([
      { kind: 'played', card: 'bomb', who: 'Bo', from: ['hand-1', 'player-1'], to: ['stack'], object: 70 },
    ]);
  });

  it('shows every play large to a viewer without a seat (20.9)', () => {
    const events: GameEvent[] = [
      { kind: 'loot_played', player: 1, object: 70, card: 'bomb' },
      { kind: 'loot_played', player: 0, object: 71, card: 'a_penny' },
    ];
    expect(effectsFor(events, { ...ctx, you: -1 }).map((e) => e.kind === 'played' && e.card)).toEqual(['bomb', 'a_penny']);
  });

  it('sends the big played card away for the middle or its own move (20.9)', () => {
    const fly: Effect = { kind: 'fly', from: ['stack'], to: ['discard-loot'], back: 'loot' };
    expect(playedEnds({ kind: 'played', card: 'bomb', who: 'Bo', from: [], to: [] }, 'a_penny')).toBe(true);
    expect(playedEnds({ kind: 'reveal', card: 'x', deck: [] }, 'bomb')).toBe(true);
    expect(playedEnds({ kind: 'dice', value: 3, label: '', player: 0, thrown: true }, 'bomb')).toBe(true);
    expect(playedEnds({ kind: 'turn', text: '', own: false }, 'bomb')).toBe(true);
    expect(playedEnds({ kind: 'draw', from: [], to: [], own: true, pace: 1 }, 'bomb')).toBe(true);
    expect(playedEnds({ kind: 'draw', from: [], to: [], own: false, pace: 1 }, 'bomb')).toBe(false);
    expect(playedEnds({ ...fly, card: 'bomb' }, 'bomb')).toBe(true);
    expect(playedEnds({ ...fly, card: 'a_penny' }, 'bomb')).toBe(false);
    expect(playedEnds({ kind: 'popup', at: [], text: '+1¢', tone: 'good' }, 'bomb')).toBe(false);
    expect(playedEnds({ kind: 'hits', hits: [] }, 'bomb')).toBe(false);
  });

  it('moves stolen cents from the victim to the thief (15.75)', () => {
    const e: GameEvent = { kind: 'stole', player: 1, amount: 2, text: '0' };
    expect(effectsFor([e], ctx)).toEqual([{ kind: 'steal', from: ['player-0'], to: ['player-1'], amount: 2 }]);
    // Without a victim only the thief's text shows.
    expect(effectsFor([{ ...e, text: '' }], ctx)).toEqual([
      { kind: 'popup', at: ['player-1'], text: '+2¢ stolen', tone: 'good' },
    ]);
  });

  it('flies given cents from the giver to the receiver; a decline pops up (ADR 041)', () => {
    const e: GameEvent = { kind: 'gave_cents', player: 0, amount: 3, by: 2 };
    expect(effectsFor([e], ctx)).toEqual([{ kind: 'give', from: ['player-0'], to: ['player-1'], amount: 3 }]);
    const no: GameEvent = { kind: 'gift_declined', player: 0, amount: 3, by: 2 };
    expect(effectsFor([no], ctx)).toEqual([{ kind: 'popup', at: ['player-1'], text: 'Declined', tone: 'bad' }]);
    // The offer itself plays nothing: the receiver's question shows it.
    expect(effectsFor([{ ...e, kind: 'gift_offered' }], ctx)).toEqual([]);
  });

  it('flies a loot card that leaves the stack from the stack (15.74)', () => {
    const e: GameEvent = { kind: 'discarded', player: 1, object: 80, prev: 70, card: 'bomb', text: 'stack' };
    expect(effectsFor([e], ctx)).toEqual([
      { kind: 'fly', from: ['played-70', 'stack-src-70', 'obj-70', 'deck-loot'], to: ['discard-loot'], card: 'bomb', back: 'loot', leaves: 70, object: 80 },
    ]);
  });

  it('plays the hits and deaths of a resolved loot before its discard flight (15.51)', () => {
    const discarded: GameEvent = { kind: 'discarded', player: 0, object: 80, prev: 70, card: 'bomb', text: 'stack' };
    const damaged: GameEvent = { kind: 'damaged', player: 1, amount: 1, source: 70, by: 1 };
    const died: GameEvent = { kind: 'died', player: 1 };
    const kinds = (events: GameEvent[]) => effectsFor(events, ctx).map((e) => e.kind);
    expect(kinds([discarded, damaged, died])).toEqual(['hits', 'deaths', 'fly']);
    // The shot flies from the card, which is still there.
    expect(effectsFor([discarded, damaged], ctx)[0]).toMatchObject({ kind: 'hits', hits: [{ from: ['obj-70', 'played-70', 'stack-src-70', 'player-0'] }] });
    expect(kinds([damaged, died, discarded])).toEqual(['hits', 'deaths', 'fly']);
    // Damage from another source does not hold the card.
    expect(kinds([discarded, { ...damaged, source: 9 }])).toEqual(['fly', 'hits']);
  });

  it('lunges the attacker at what its attack damaged, with no pending popup', () => {
    const events: GameEvent[] = [
      { kind: 'damaged', player: -1, object: 40, amount: 1, source: 30, text: 'combat' },
      { kind: 'damaged', player: 1, amount: 2, source: 40, text: 'combat' },
      { kind: 'damaged', player: 0, amount: 1, source: 40, text: 'combat' },
      { kind: 'damage_pending', player: -1, object: 40, amount: 1, text: 'combat' },
    ];
    expect(effectsFor(events, ctx)).toEqual([
      { kind: 'lunge', from: ['obj-30'], to: ['obj-40'], amount: 1 },
      { kind: 'lunge', from: ['obj-40'], to: ['obj-31', 'player-1'], amount: 2 },
      { kind: 'lunge', from: ['obj-40'], to: ['player-0'], amount: 1 },
    ]);
  });

  it('hits every card other damage lands on at once, from its source', () => {
    const events: GameEvent[] = [
      { kind: 'damage_pending', player: -1, object: 40, amount: 1 },
      { kind: 'damaged', player: -1, object: 40, amount: 1, source: 7 },
      { kind: 'damaged', player: 1, amount: 2, source: 7 },
      { kind: 'damaged', player: 0, amount: 1 },
      { kind: 'gained_cents', player: 0, amount: 1 },
      { kind: 'damaged', player: -1, object: 41, amount: 1, source: 7 },
    ];
    const from = ['obj-7', 'played-7', 'stack-src-7'];
    expect(effectsFor(events, ctx)).toEqual([
      {
        kind: 'hits',
        hits: [
          { from, to: ['obj-40'], amount: 1 },
          { from, to: ['obj-31', 'player-1'], amount: 2 },
          { from: [], to: ['player-0'], amount: 1 },
        ],
      },
      { kind: 'popup', at: ['player-0'], text: '+1¢', tone: 'good' },
      { kind: 'hits', hits: [{ from, to: ['obj-41'], amount: 1 }] },
    ]);
  });

  it('flies damage from its source, else from the player who dealt it (15.77)', () => {
    const hits = (e: GameEvent) => {
      const first = effectsFor([e], ctx).at(0);
      return first?.kind === 'hits' ? first.hits.at(0)?.from : undefined;
    };
    // Bo (by 2) has the character 31; Ann (by 1) has none known.
    expect(hits({ kind: 'damaged', player: 0, amount: 1, source: 7, by: 2 })).toEqual([
      'obj-7',
      'played-7',
      'stack-src-7',
      'obj-31',
      'player-1',
    ]);
    expect(hits({ kind: 'damaged', player: 1, amount: 1, by: 1 })).toEqual(['player-0']);
    expect(hits({ kind: 'damaged', player: 1, amount: 1 })).toEqual([]);
  });

  it('marks dying cards with skulls, where they were', () => {
    const events: GameEvent[] = [
      { kind: 'died', player: -1, object: 90, prev: 40, card: 'fly' },
      { kind: 'died', player: 1, object: 31, card: 'cain' },
    ];
    expect(effectsFor(events, ctx)).toEqual([{ kind: 'deaths', at: [['obj-40'], ['obj-31']], player: true, sound: 'playerDied' }]);
  });

  // A player's died comes only once nothing can undo it (18.8).
  it('sounds a player death, and a monster death not at all', () => {
    const monster: GameEvent = { kind: 'died', player: -1, object: 90, prev: 40, card: 'fly' };
    expect(effectsFor([monster], ctx)).toEqual([{ kind: 'deaths', at: [['obj-40']] }]);
    const player: GameEvent = { kind: 'died', player: 1, object: 31, card: 'cain' };
    expect(effectsFor([player], ctx)).toMatchObject([{ kind: 'deaths', player: true, sound: 'playerDied' }]);
  });

  // One sound per moment (20.14): players who die in one update make one
  // death sound, though other effects come between their skulls; each
  // death still weighs as key and shakes the table.
  it('queues one death sound for three deaths in an update', () => {
    const events: GameEvent[] = [
      { kind: 'died', player: 0 },
      { kind: 'gained_cents', player: 0, amount: 1 },
      { kind: 'died', player: 1 },
      { kind: 'gained_cents', player: 1, amount: 1 },
      { kind: 'died', player: 2 },
    ];
    const deaths = effectsFor(events, ctx).filter((e) => e.kind === 'deaths');
    expect(deaths).toHaveLength(3);
    expect(deaths.filter((e) => e.sound)).toEqual([expect.objectContaining({ sound: 'playerDied' })]);
    expect(deaths.at(0)?.sound).toBe('playerDied');
    expect(deaths.map((e) => e.player)).toEqual([true, true, true]);
    expect(deaths.map(weightOf)).toEqual(['key', 'key', 'key']);
  });

  it('throws a fresh roll; a changed roll only spins in (15.62)', () => {
    const events: GameEvent[] = [
      { kind: 'dice_rolled', player: 0, amount: 2, text: 'reroll' },
      { kind: 'roll_changed', player: 0, amount: 3 },
    ];
    expect(effectsFor(events, ctx)).toEqual([
      { kind: 'dice', value: 2, label: 'reroll', player: 0, thrown: true },
      { kind: 'dice', value: 3, label: "Ann's roll: 3", player: 0 },
    ]);
  });

  it('throws every die of a roll of several dice (19.39)', () => {
    const events: GameEvent[] = [{ kind: 'dice_rolled', player: 1, amount: 2, dice: [2, 6, 3, 5], text: 'reroll' }];
    expect(effectsFor(events, ctx)).toEqual([{ kind: 'dice', value: 2, label: 'reroll', player: 1, thrown: true, dice: [2, 6, 3, 5] }]);
  });

  it('changes a roll from its old value, from the card that changed it (15.76)', () => {
    // The shown stack holds roll 7 at 2; roll 8 is thrown in this update.
    const events: GameEvent[] = [
      { kind: 'roll_changed', player: 1, amount: 3, stack_id: 7, source: 44 },
      { kind: 'roll_changed', player: 1, amount: 4, stack_id: 7 },
      { kind: 'dice_rolled', player: 0, amount: 5, stack_id: 8 },
      { kind: 'roll_changed', player: 0, amount: 6, stack_id: 8, source: 45 },
    ];
    expect(effectsFor(events, ctx).filter((e) => e.kind === 'dice' && !e.thrown)).toEqual([
      { kind: 'dice', value: 3, label: "Bo's roll: 2 → 3", player: 1, old: 2, source: ['obj-44', 'stack-src-44'] },
      { kind: 'dice', value: 4, label: "Bo's roll: 3 → 4", player: 1, old: 3 },
      { kind: 'dice', value: 6, label: "Ann's roll: 5 → 6", player: 0, old: 5, source: ['obj-45', 'stack-src-45'] },
    ]);
  });

  it('places a card put into a slot before the attack roll after it (19.3)', () => {
    const events: GameEvent[] = [
      { kind: 'card_revealed', player: -1, object: 50, card: 'fly' },
      { kind: 'attack_target', player: 0, object: 50, card: 'fly' },
      { kind: 'dice_rolled', player: 0, amount: 4, label: { key: 'event.attack_roll' } },
    ];
    expect(effectsFor(events, ctx)).toEqual([
      { kind: 'reveal', card: 'fly', deck: ['deck-loot'], hold: true, object: 50 },
      { kind: 'place', from: ['deck-loot'], to: ['monster-slot-1'], card: 'fly', back: 'loot', middle: true, object: 50 },
      { kind: 'dice', value: 4, label: 'attack roll', player: 0, thrown: true },
    ]);
  });

  it('shows a card revealed in the update before large only once (19.4)', () => {
    const e: GameEvent = { kind: 'card_revealed', player: -1, object: 50, card: 'pin' };
    expect(effectsFor([e], ctx)).toEqual([
      { kind: 'place', from: ['deck-loot'], to: ['monster-slot-1'], card: 'pin', back: 'loot', object: 50 },
    ]);
  });

  // Seed 780402, one update: Chest is revealed on top of the monster
  // deck and put back (Cheese Grater, object 54); Tumor dies and Chest
  // is revealed into its slot (object 684). Two showings (19.191).
  it('shows a card revealed on its deck, then into a slot, twice (19.191)', () => {
    const events: GameEvent[] = [
      { kind: 'card_revealed', player: -1, object: 54, card: 'chest', text: 'monster deck' },
      { kind: 'card_revealed', player: -1, object: 684, card: 'chest' },
    ];
    const c = { ...ctx, card: monster, slot: (id: number) => (id === 684 ? 'monster-slot-0' : undefined) };
    expect(effectsFor(events, c)).toEqual([
      { kind: 'reveal', card: 'chest', deck: ['deck-monster'], object: 54 },
      { kind: 'reveal', card: 'chest', deck: ['deck-monster'], hold: true, object: 684 },
      { kind: 'place', from: ['deck-monster'], to: ['monster-slot-0'], card: 'chest', back: 'monster', middle: true, object: 684 },
    ]);
  });

  // The update before showed the card: a deck attack's card waiting for
  // its slot, or the same object (19.4). One that moved, or another
  // copy, shows again (19.191).
  it('tells if the update on screen showed the card already', () => {
    const view = { revealed: { id: 40, card: 'pin' } } as unknown as GameView;
    expect(seenBefore({ events: null, view }, 'pin', 50)).toBe(true);
    const deck: GameEvent = { kind: 'card_revealed', player: -1, object: 54, card: 'chest', text: 'monster deck' };
    const shown = { events: [deck], view: {} as GameView };
    expect(seenBefore(shown, 'chest', 54)).toBe(true);
    expect(seenBefore(shown, 'chest', undefined)).toBe(true);
    expect(seenBefore(shown, 'chest', 684)).toBe(false);
    expect(seenBefore(shown, 'pin', 50)).toBe(false);
    expect(seenBefore(null, 'chest', 54)).toBe(false);
  });

  it('neither reveals nor places a card a dead monster uncovered (19.72)', () => {
    const e: GameEvent = { kind: 'card_revealed', player: -1, object: 50, prev: 41, card: 'fly' };
    expect(effectsFor([e], ctx)).toEqual([]);
  });

  it('flies a dead monster from its slot to the discard or its player, also in a later update (19.73)', () => {
    // Monster 40 dies in slot 0 (held object 90); one with a soul, 41,
    // dies in slot 2 (held 91) and becomes a soul after a reward roll.
    const before = (id: number) => new Map([[40, 'monster-slot-0'], [41, 'monster-slot-2']]).get(id);
    const c = { ...ctx, card: monster, before, diedAt: new Map<number, Death>() };
    const deaths: GameEvent[] = [
      { kind: 'died', player: -1, object: 90, prev: 40, card: 'fly' },
      { kind: 'died', player: -1, object: 91, prev: 41, card: 'boss' },
      { kind: 'discarded', player: -1, object: 92, prev: 90, card: 'fly' },
    ];
    expect(effectsFor(deaths, c)).toEqual([
      { kind: 'deaths', at: [['obj-40'], ['obj-41']] },
      { kind: 'fly', from: ['monster-slot-0'], to: ['discard-monster'], card: 'fly', back: 'monster', lifts: 40, object: 92 },
    ]);
    expect(effectsFor([{ kind: 'dice_rolled', player: 1, amount: 4, label: { key: 'event.reward_roll' } }], c)).toHaveLength(1);
    const soul: GameEvent = { kind: 'gained_soul', player: 1, object: 93, prev: 91, card: 'boss' };
    expect(effectsFor([soul], c)).toEqual([
      { kind: 'fly', from: ['monster-slot-2'], to: ['player-1'], card: 'boss', back: 'monster', lifts: 41, sound: 'soulGain', object: 93 },
    ]);
    // Each is flown once.
    expect(c.diedAt.size).toBe(0);
  });

  // Each gained soul flies with its sound (19.73).
  it('flies another soul from its place with the soul sound (19.73)', () => {
    const c = { ...ctx, diedAt: new Map<number, Death>() };
    const chest: GameEvent = { kind: 'gained_soul', player: 0, object: 60, prev: 55, card: 'holy_chest' };
    expect(effectsFor([chest], c)).toEqual([
      { kind: 'fly', from: ['obj-55'], to: ['player-0'], card: 'holy_chest', back: 'monster', lifts: 55, sound: 'soulGain', object: 60 },
    ]);
  });

  // A bonus soul flies from its card on the board, with its own sound (18.13).
  it('flies a bonus soul from its board card with its own sound (18.13)', () => {
    const bonusOnBoard = (ref: string) => (ref === 'soul_of_envy' ? { zone: 'obj-62', object: 62 } : undefined);
    const bonus: GameEvent = { kind: 'gained_soul', player: 0, object: 61, card: 'soul_of_envy', text: 'bonus soul' };
    expect(effectsFor([bonus], { ...ctx, bonusBefore: bonusOnBoard })).toEqual([
      { kind: 'fly', from: ['obj-62'], to: ['player-0'], card: 'soul_of_envy', back: 'soul', lifts: 62, sound: 'soulGain', object: 61 },
    ]);
    // Not on the board before: no flight, no sound.
    expect(effectsFor([bonus], ctx)).toEqual([]);
  });

  // The Lost Soul becomes a soul in play: its sound, held for a beat (18.14).
  it('plays the Lost Soul sound when it becomes a soul, with no flight (18.14)', () => {
    const lostSoul = (ref: string): CardInfo | undefined =>
      ref === 'lost_soul' ? { ref, set: 'b2', type: 'Lost Soul Card', name: 'Lost Soul', effects: [], footnotes: [], stats: [], rewards: [], image: '' } : ctx.card(ref);
    const e: GameEvent = { kind: 'gained_soul', player: 0, object: 70, card: 'lost_soul' };
    expect(effectsFor([e], { ...ctx, card: lostSoul })).toEqual([{ kind: 'sound', sound: 'soulGain' }]);
    // Another soul in play, with no prev, stays silent.
    const other: GameEvent = { kind: 'gained_soul', player: 0, object: 71, card: 'boss' };
    expect(effectsFor([other], ctx)).toEqual([]);
  });

  it('only reveals a card that is in no slot', () => {
    const e: GameEvent = { kind: 'card_revealed', player: 0, object: 51, card: 'fly' };
    expect(effectsFor([e], ctx)).toEqual([{ kind: 'reveal', card: 'fly', deck: ['deck-loot'], object: 51 }]);
  });

  // Q-60 names Lost Soul, The Bone, Cursed Soul, Ultra Flesh Kid and The
  // Chest: a soul now, but nobody gained one. The sound stays (owner,
  // step 37, question 6), for each of them.
  it('plays the soul sound for every item that becomes a soul, with no flight (Q-60, FR-75)', () => {
    const e: GameEvent = { kind: 'gained_soul', player: 0, object: 72, card: 'the_chest', text: 'became' };
    expect(effectsFor([e], ctx)).toEqual([{ kind: 'sound', sound: 'soulGain' }]);
  });

  // The Clicker: "Replace your character with it and your starting item
  // with the chosen card's starting item." The old two go outside the
  // game (R-ZONE-13), to no pile: they fade in place (owner, step 37,
  // question 5). The events are the engine's; Isaac is object 0, which
  // an event leaves out.
  it('fades the cards that leave the game where they lie (FR-76)', () => {
    const events: GameEvent[] = [
      { kind: 'discarded', player: 0, card: 'the_d6', text: 'outside the game', prev: 1 },
      { kind: 'character_dealt', player: 0, object: 94, card: 'samson', text: 'replaced' },
    ];
    const [effect] = effectsFor(events, ctx);
    expect(effectsFor(events, ctx)).toEqual([{ kind: 'leave', at: [['obj-1'], ['obj-0']] }]);
    expect(effect && weightOf(effect)).toBe('minor');
    expect(catchUp(effectsFor(events, ctx), 'off', 0)).toEqual([]);
    // The characters dealt at the start leave nothing.
    expect(effectsFor([{ kind: 'character_dealt', player: 0, object: 1, card: 'isaac' }], ctx)).toEqual([]);
  });

  // Dogma: "put a card named The Harbingers from outside the game into a
  // monster slot". It is a monster (cmd/cardgen/gen.go), never a loot card.
  it('shows The Harbingers as a monster; a rule card moves to no pile (FR-74)', () => {
    const typed = (type: string) => ({ ...ctx, card: (ref: string): CardInfo => ({ ...monster(ref), type }) });
    const e: GameEvent = { kind: 'card_revealed', player: -1, object: 50, card: 'the_harbingers' };
    expect(effectsFor([e], typed('Outside Card'))).toMatchObject([
      { kind: 'reveal', deck: ['deck-monster'] },
      { kind: 'place', from: ['deck-monster'], to: ['monster-slot-1'], back: 'monster' },
    ]);
    expect(effectsFor([e, { kind: 'discarded', player: -1, object: 51, prev: 50, card: 'the_rule' }], typed('Challenge Card'))).toEqual([]);
  });

  it('holds a reveal only for a move of its card right after it (15.73)', () => {
    const reveal: GameEvent = { kind: 'card_revealed', player: -1, object: 51, card: 'fly', text: 'loot deck' };
    const discard = (card: string): GameEvent => ({ kind: 'discarded', player: -1, object: 60, card });
    expect(effectsFor([reveal, discard('fly')], ctx)).toEqual([
      { kind: 'reveal', card: 'fly', deck: ['deck-loot'], hold: true, object: 51 },
      { kind: 'fly', from: ['obj-60', 'deck-loot'], to: ['discard-loot'], card: 'fly', back: 'loot', middle: true, object: 60 },
    ]);
    expect(effectsFor([reveal, discard('cain')], ctx)[0]).toEqual({ kind: 'reveal', card: 'fly', deck: ['deck-loot'], object: 51 });
    const later: GameEvent[] = [reveal, { kind: 'gained_cents', player: 0, amount: 1 }, discard('fly')];
    expect(effectsFor(later, ctx)[0]).toEqual({ kind: 'reveal', card: 'fly', deck: ['deck-loot'], object: 51 });
  });
});

describe('lethal hits (20.3)', () => {
  it('marks a hit that leaves no HP, or whose target dies in the update', () => {
    const events: GameEvent[] = [
      { kind: 'damaged', player: -1, object: 42, amount: 4, source: 30, text: 'combat' },
      { kind: 'damaged', player: -1, object: 40, amount: 1, source: 30, text: 'combat' },
      { kind: 'damaged', player: -1, object: 43, amount: 2, source: 7 },
      { kind: 'damaged', player: 1, amount: 2, source: 7 },
      { kind: 'died', player: -1, object: 99, prev: 43 },
      { kind: 'died', player: 1 },
    ];
    expect(effectsFor(events, ctx).slice(0, 3)).toEqual([
      { kind: 'lunge', from: ['obj-30'], to: ['obj-42'], amount: 4, lethal: true },
      { kind: 'lunge', from: ['obj-30'], to: ['obj-40'], amount: 1 },
      {
        kind: 'hits',
        hits: [
          { from: ['obj-7', 'played-7', 'stack-src-7'], to: ['obj-43'], amount: 2, lethal: true },
          { from: ['obj-7', 'played-7', 'stack-src-7'], to: ['obj-31', 'player-1'], amount: 2, lethal: true },
        ],
      },
    ]);
  });

  it('reads the HP of a player, by id or character, and of a monster', () => {
    const view = {
      players: [{ id: 1, hp: 0, character: { id: 31 } }],
      monsters: [{ top: { id: 40, stats: { hp: 2 } } }, {}],
    } as unknown as GameView;
    expect(hpOf(view, { kind: 'damaged', player: 1 })).toBe(0);
    expect(hpOf(view, { kind: 'damaged', player: 1, object: 31 })).toBe(0);
    expect(hpOf(view, { kind: 'damaged', player: -1, object: 40 })).toBe(2);
    expect(hpOf(view, { kind: 'damaged', player: -1, object: 41 })).toBeUndefined();
  });

  it("reads a final boss's and a minion's HP too (14.25)", () => {
    const view = {
      players: [],
      monsters: [{}],
      bosses: [{ top: { id: 50, stats: { hp: 5 } } }],
      minions: [{ top: { id: 60, stats: { hp: 1 } } }],
    } as unknown as GameView;
    expect(hpOf(view, { kind: 'damaged', player: -1, object: 50 })).toBe(5);
    expect(hpOf(view, { kind: 'damaged', player: -1, object: 60 })).toBe(1);
  });
});

describe('challenge effects (14.25)', () => {
  it('brings a minion from the monster deck to its slot, else to the row', () => {
    const minion = { ...ctx, card: monster, slot: (id: number) => (id === 70 ? 'minion-slot-2' : undefined) };
    // The slot's card_revealed brings it; minion_arrived is history only.
    const events: GameEvent[] = [
      { kind: 'card_revealed', player: -1, object: 70, card: 'gaper' },
      { kind: 'minion_arrived', player: -1, object: 70, card: 'gaper' },
    ];
    expect(effectsFor(events, minion)).toEqual([
      // The reveal holds it in the middle; it flies on from there (15.73).
      { kind: 'reveal', card: 'gaper', deck: ['deck-monster'], hold: true, object: 70 },
      { kind: 'place', from: ['deck-monster'], to: ['minion-slot-2', 'minions'], card: 'gaper', back: 'monster', middle: true, object: 70 },
    ]);
  });

  it("shows a present's counters going and coming, and where it went", () => {
    expect(effectsFor([{ kind: 'present_counters', player: -1, object: 80, amount: -4, text: 'cents' }], ctx)).toEqual([
      { kind: 'popup', at: ['present-cents'], text: '−4', tone: 'bad' },
    ]);
    expect(effectsFor([{ kind: 'present_counters', player: 0, object: 80, amount: 2, text: 'loot' }], ctx)).toEqual([
      { kind: 'popup', at: ['present-loot'], text: '+2', tone: 'good' },
    ]);
    expect(effectsFor([{ kind: 'present_destroyed', player: -1, object: 81, card: 'the_d6', text: 'soul' }], ctx)).toEqual([
      { kind: 'fly', from: ['present-soul'], to: ['discard-treasure'], card: 'the_d6', back: 'treasure', object: 81 },
    ]);
    expect(effectsFor([{ kind: 'present_given', player: 1, object: 82, card: 'the_d6', text: 'treasure' }], ctx)).toEqual([
      { kind: 'fly', from: ['present-treasure'], to: ['player-1'], card: 'the_d6', back: 'treasure', sound: 'treasureGain', object: 82 },
    ]);
  });

  it('ends a challenge with a banner, won or lost', () => {
    expect(effectsFor([{ kind: 'challenge_won', player: -1 }], ctx)).toEqual([{ kind: 'banner', text: 'Challenge won!', won: true }]);
    expect(effectsFor([{ kind: 'challenge_lost', player: -1 }], ctx)).toEqual([{ kind: 'banner', text: 'Challenge lost', won: true }]);
  });
});

describe('slotZone', () => {
  it('names the monster, shop or room slot a card is the top of', () => {
    const view = {
      monsters: [{ top: { id: 7 } }, { top: { id: 8 } }],
      shop: [{}, { top: { id: 9 } }],
      rooms: [{ top: { id: 11 } }],
    } as unknown as GameView;
    expect(slotZone(view, 8)).toBe('monster-slot-1');
    expect(slotZone(view, 9)).toBe('shop-slot-1');
    expect(slotZone(view, 11)).toBe('room-slot-0');
    expect(slotZone(view, 10)).toBeUndefined();
  });

  it("names a challenge's final boss and minion slots (14.25)", () => {
    const view = { monsters: [], shop: [], bosses: [{ top: { id: 20 } }], minions: [{ top: { id: 21 } }, { top: { id: 22 } }] } as unknown as GameView;
    expect(slotZone(view, 20)).toBe('boss-slot-0');
    expect(slotZone(view, 22)).toBe('minion-slot-1');
  });
});

describe('shopSlot', () => {
  it('finds the shop slot a card tops, and its object (18.9)', () => {
    const view = { shop: [{}, { top: { id: 9, card: 'the_d6' } }] } as unknown as GameView;
    expect(shopSlot(view, 'the_d6')).toEqual({ zone: 'shop-slot-1', object: 9 });
    expect(shopSlot(view, 'the_d20')).toBeUndefined();
  });
});

describe('chargedIn (20.8)', () => {
  it("lists a player's charged character and items, not monsters or souls", () => {
    const view = {
      players: [
        { id: 0, character: { id: 1, role: 1, charged: false }, in_play: [{ id: 2, role: 2, charged: true }] },
        {
          id: 1,
          character: { id: 11, role: 1, charged: true },
          in_play: [
            { id: 12, role: 2, charged: true },
            { id: 13, role: 2, charged: false },
            { id: 14, role: 5, charged: true },
          ],
        },
      ],
    } as unknown as GameView;
    expect(chargedIn(view, 1)).toEqual([11, 12]);
    expect(chargedIn(view, 0)).toEqual([2]);
    expect(chargedIn(view, 3)).toEqual([]);
  });
});

describe('scaleFor', () => {
  it('follows the speed setting', () => {
    expect(scaleFor('normal', 0, 1)).toBe(1);
    expect(scaleFor('slow', 0, 1)).toBe(1.6);
    expect(scaleFor('off', 0, 1)).toBe(0);
  });

  it('shortens bursts and a long queue, never to nothing (20.12)', () => {
    expect(scaleFor('normal', 4, 1)).toBe(1);
    expect(scaleFor('normal', 5, 1)).toBe(0.4);
    expect(scaleFor('normal', 0, 7)).toBe(0.4);
    expect(scaleFor('normal', 20, 1)).toBe(0.4);
    expect(scaleFor('off', 20, 1)).toBe(0);
  });
});

describe('catchUp (20.12)', () => {
  const at = ['x'];
  // One effect of each weight, and every key effect.
  const minor: Effect[] = [
    { kind: 'popup', at, text: '+1¢', tone: 'good' },
    { kind: 'steal', from: at, to: at, amount: 1 },
    { kind: 'draw', from: at, to: at, own: false, pace: 1 },
    { kind: 'fly', from: at, to: at, back: 'loot' },
  ];
  const normal: Effect[] = [
    { kind: 'lunge', from: at, to: at, amount: 1 },
    { kind: 'deaths', at: [at] },
    { kind: 'turn', text: 'Pim', own: false },
    { kind: 'dice', value: 3, label: '', player: 0 },
    { kind: 'give', from: at, to: at, amount: 1 },
  ];
  const key: Effect[] = [
    { kind: 'deaths', at: [at], player: true, sound: 'playerDied' },
    { kind: 'deaths', at: [at], player: true },
    { kind: 'fly', from: at, to: at, back: 'monster', sound: 'soulGain' },
    { kind: 'sound', sound: 'soulGain' },
    { kind: 'banner', text: 'Ola wins', won: true },
    { kind: 'turn', text: 'Ola', own: true },
  ];
  const kinds = (p: { effect: Effect }[]) => p.map((x) => x.effect);

  it('weighs effects: key, normal, minor', () => {
    expect(minor.map(weightOf)).toEqual(minor.map(() => 'minor'));
    expect(normal.map(weightOf)).toEqual(normal.map(() => 'normal'));
    expect(key.map(weightOf)).toEqual(key.map(() => 'key'));
  });

  it('plays everything while the queue is short', () => {
    const all = [...minor, ...normal.slice(0, 2)];
    expect(catchUp(all, 'normal', 2)).toEqual(all.map((effect) => ({ effect, scale: 1 })));
  });

  it('drops minor effects first, then shortens, then keeps only key ones', () => {
    const popup: Effect = { kind: 'popup', at, text: '+1¢', tone: 'good' };
    const lunge: Effect = { kind: 'lunge', from: at, to: at, amount: 1 };
    const death: Effect = { kind: 'deaths', at: [at], player: true, sound: 'playerDied' };
    const all = [popup, lunge, death];
    expect(catchUp(all, 'normal', 3)).toEqual([
      { effect: lunge, scale: 1 },
      { effect: death, scale: 1 },
    ]);
    expect(catchUp(all, 'normal', 5)).toEqual([
      { effect: lunge, scale: 0.4 },
      { effect: death, scale: 0.4 },
    ]);
    expect(catchUp(all, 'normal', 9)).toEqual([{ effect: death, scale: 0.4 }]);
  });

  it('keeps every key effect with a queue of 20', () => {
    const all = [...minor, ...key, ...normal, ...key];
    const kept = catchUp(all, 'normal', 20);
    expect(kinds(kept)).toEqual([...key, ...key]);
    expect(kept.every((p) => p.scale === 0.4)).toBe(true);
  });

  it('plays nothing with speed "off"', () => {
    expect(catchUp(key, 'off', 0)).toEqual([]);
  });

  it('keeps a reveal that holds its card for a key move', () => {
    const reveal: Effect = { kind: 'reveal', card: 'c', deck: at, hold: true };
    const fly: Effect = { kind: 'fly', from: at, to: at, card: 'c', back: 'monster', middle: true, sound: 'soulGain' };
    expect(kinds(catchUp([reveal, fly], 'normal', 20))).toEqual([reveal, fly]);
  });
});

// update makes an update whose turn number tells it apart, with one dice
// roll in its events.
function update(n: number): Update {
  return {
    step: n,
    events: [{ kind: 'dice_rolled', player: 0, amount: n }],
    view: { turn: { number: n } } as Update['view'],
    allowed: null,
    seats: null,
  };
}

describe('createPlayback', () => {
  // An error no test expects fails the run.
  const rethrow = (e: unknown) => {
    throw e;
  };
  function setup() {
    const shown: number[] = [];
    const played: Effect[] = [];
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: rethrow,
      show: (u) => {
        current = u;
        shown.push(u.step);
      },
      run: (e) => {
        played.push(e);
        return new Promise((resolve) => setTimeout(resolve, 1));
      },
      effects: (u) => effectsFor(u.events ?? [], ctx),
      speed: () => 'normal',
      shown: () => current,
    });
    return { playback, shown, played };
  }

  it('shows the first update at once, then plays effects before each view', async () => {
    const { playback, shown, played } = setup();
    playback.push({ ...update(1), events: [] });
    playback.push(update(2));
    await playback.idle();
    expect(shown).toEqual([1, 2]);
    expect(played).toEqual([{ kind: 'dice', value: 2, label: '', player: 0, thrown: true }]);
  });

  // An update with nothing to play is on the table in the task that
  // brought it, so the table is drawn once for it (37.19).
  it('shows an update with no effects at once, and in its turn after one that plays', async () => {
    const { playback, shown } = setup();
    playback.push({ ...update(1), events: [] });
    expect(shown).toEqual([1]);
    await playback.idle();
    playback.push({ ...update(2), events: [] });
    expect(shown).toEqual([1, 2]);
    await playback.idle();
    playback.push(update(3));
    playback.push({ ...update(4), events: [] });
    expect(shown).toEqual([1, 2]);
    expect(playback.pending()).toBe(1);
    await playback.idle();
    expect(shown).toEqual([1, 2, 3, 4]);
  });

  it("plays the first update's effects once it is drawn: Cain goes first (15.43)", async () => {
    const shown: number[] = [];
    const order: string[] = [];
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: rethrow,
      show: (u) => {
        current = u;
        shown.push(u.step);
        order.push('show');
      },
      run: (e) => {
        order.push(e.kind);
        return Promise.resolve();
      },
      effects: (u) => effectsFor(u.events ?? [], ctx),
      speed: () => 'normal',
      shown: () => current,
    });
    playback.push({ ...update(0), events: [{ kind: 'first_player', player: 1, card: 'cain', text: 'character' }] });
    await playback.idle();
    expect(shown).toEqual([0]);
    expect(order).toEqual(['show', 'banner']);
  });

  it('shows every update of a fast burst, in order, ending on the last', async () => {
    const { playback, shown, played } = setup();
    for (let n = 1; n <= 30; n++) {
      playback.push(update(n));
    }
    await playback.idle();
    expect(shown).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    // A long queue skips effects until it catches up.
    expect(played.length).toBeLessThan(29);
    expect(played.at(-1)).toEqual({ kind: 'dice', value: 30, label: '', player: 0, thrown: true });
  });

  it('plays every key effect of a queue of 20 updates (20.12)', async () => {
    const { playback, shown, played } = setup();
    playback.push({ ...update(0), events: [] });
    for (let n = 1; n <= 20; n++) {
      playback.push({
        ...update(n),
        events: [
          { kind: 'gained_cents', player: 0, amount: 1 },
          { kind: 'dice_rolled', player: 0, amount: n },
          ...(n % 5 === 0 ? [{ kind: 'died' as const, player: 0 }] : []),
        ],
      });
    }
    await playback.idle();
    expect(shown.length).toBe(21);
    expect(played.filter((e) => e.kind === 'deaths')).toHaveLength(4);
    expect(played.filter((e) => e.kind === 'popup').length).toBeLessThan(5);
  });

  it('an error in one update costs its effects only: every view shows (FR-12)', async () => {
    const shown: number[] = [];
    const played: number[] = [];
    const failed: string[] = [];
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: (e) => failed.push(e instanceof Error ? e.message : ''),
      show: (u) => {
        current = u;
        shown.push(u.step);
        if (u.step === 4) {
          throw new Error('show');
        }
      },
      run: (e) => {
        const value = e.kind === 'dice' ? e.value : 0;
        played.push(value);
        return value === 3 ? Promise.reject(new Error('run')) : Promise.resolve();
      },
      effects: (u) => {
        if (u.step === 2) {
          throw new Error('effects');
        }
        return effectsFor(u.events ?? [], ctx);
      },
      speed: () => 'normal',
      shown: () => current,
    });
    playback.push({ ...update(1), events: [] });
    playback.push(update(2));
    playback.push({ ...update(3), events: [3, 5].map((amount) => ({ kind: 'dice_rolled', player: 0, amount })) });
    playback.push(update(4));
    playback.push(update(5));
    await playback.idle();
    expect(shown).toEqual([1, 2, 3, 4, 5]);
    expect(played).toEqual([3, 5, 4, 5]);
    expect(failed).toEqual(['effects', 'run', 'show']);
  });

  it('cancel also stops the update playing now: no more effects, no view (10.2)', async () => {
    const shown: number[] = [];
    const played: Effect[] = [];
    let end: () => void = () => undefined;
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: rethrow,
      show: (u) => {
        current = u;
        shown.push(u.step);
      },
      run: (e) => {
        played.push(e);
        return new Promise((resolve) => {
          end = resolve;
        });
      },
      effects: (u) => effectsFor(u.events ?? [], ctx),
      speed: () => 'normal',
      shown: () => current,
    });
    playback.push({ ...update(1), events: [] });
    playback.push({ ...update(2), events: [{ kind: 'dice_rolled', player: 0, amount: 1 }, { kind: 'dice_rolled', player: 0, amount: 2 }] });
    playback.push(update(3));
    await vi.waitFor(() => {
      expect(played).toHaveLength(1);
    });
    playback.cancel();
    end();
    await playback.idle();
    expect(shown).toEqual([1]);
    expect(played).toHaveLength(1);
  });

  it("divides the effects' times by the rate: a replay's speed (10.2)", async () => {
    const scales: number[] = [];
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: rethrow,
      show: (u) => {
        current = u;
      },
      run: (_, scale) => {
        scales.push(scale);
        return Promise.resolve();
      },
      effects: (u) => effectsFor(u.events ?? [], ctx),
      speed: () => 'normal',
      rate: () => 4,
      shown: () => current,
    });
    playback.push({ ...update(0), events: [] });
    playback.push(update(1));
    await playback.idle();
    expect(scales).toEqual([0.25]);
  });
});
