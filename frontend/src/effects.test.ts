import { describe, expect, it } from 'vitest';
import kindList from '../../.cache/engine/testdata/event_kinds.txt?raw';
import type { CardInfo } from './cards';
import { chargedIn, curseSlot, effectKinds, effectsFor, hpOf, playedEnds, seenBefore, shopSlot, slotZone, type Death, type Effect } from './effects';
import contract from './contract.json';
import { ctx } from './effectsFixture';
import { catchUp, weightOf } from './pace';
import type { GameEvent, GameView } from './protocol';

// monster knows every card as a monster (19.73).
const monster = (ref: string): CardInfo => ({ ref, set: 'b2', type: 'Basic Monster Card', kind: 'monster', name: ref, effects: [], footnotes: [], stats: [], rewards: [], image: '' });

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

  // R-ABIL-20: "when it enters play the active player picks a player who
  // gains it". Black Candle takes one out of the deck; Curse of the
  // Soulless passes one on, by names its old holder, plus 1.
  it('flies a curse to the player who gains it: from its slot, the deck or its old holder (FR-42)', () => {
    const e: GameEvent = { kind: 'cursed', player: 1, object: 70, card: 'curse_of_loss' };
    const curseBefore = (ref: string) => (ref === 'curse_of_loss' ? { zone: 'monster-slot-1', object: 44 } : undefined);
    const fly = { kind: 'fly', to: ['player-1'], card: 'curse_of_loss', back: 'monster', object: 70 };
    expect(effectsFor([e], { ...ctx, curseBefore })).toEqual([{ ...fly, from: ['monster-slot-1'], lifts: 44 }]);
    expect(effectsFor([e], ctx)).toEqual([{ ...fly, from: ['deck-monster'] }]);
    expect(effectsFor([{ ...e, by: 1 }], { ...ctx, curseBefore })).toEqual([{ ...fly, from: ['obj-70', 'player-0'] }]);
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
    // From the table: its place shows it no more meanwhile (37.30).
    const e: GameEvent = { kind: 'discarded', player: -1, object: 12, prev: 7, card: 'fly' };
    expect(effectsFor([e], { ...ctx, card: monster })).toEqual([
      { kind: 'fly', from: ['obj-7', 'deck-monster'], to: ['discard-monster'], card: 'fly', back: 'monster', lifts: 7, object: 12 },
    ]);
    // From a hand: the event names no old object.
    expect(effectsFor([{ kind: 'discarded', player: 1, object: 13, card: 'a_dime' }], ctx)).toEqual([
      { kind: 'fly', from: ['obj-13', 'hand-1', 'player-1', 'deck-loot'], to: ['discard-loot'], card: 'a_dime', back: 'loot', object: 13 },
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

  // R-MECH-42: a player who loses more than they have loses what they
  // have, and Go sends that number; 0 is no loss to show.
  it('pops up lost cents on the player, and nothing for a loss of 0 (FR-42)', () => {
    const lost: GameEvent = { kind: 'lost_cents', player: 1, amount: 3 };
    expect(effectsFor([lost], ctx)).toEqual([{ kind: 'popup', at: ['player-1'], text: '−3¢', tone: 'bad' }]);
    expect(effectsFor([{ kind: 'lost_cents', player: 1, amount: 0 }, { kind: 'lost_cents', player: 1 }], ctx)).toEqual([]);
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
    const c = { ...ctx, card: monster, diedAt: new Map<number, Death>() };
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
      ref === 'lost_soul' ? { ref, set: 'b2', type: 'Lost Soul Card', kind: 'loot', name: 'Lost Soul', effects: [], footnotes: [], stats: [], rewards: [], image: '' } : ctx.card(ref);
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
  // monster slot". It is a monster, never a loot card.
  // typed knows cards by their printed type, with the kind Go sends for it.
  const typed = (types: Record<string, string>) => ({ ...ctx, diedAt: new Map<number, Death>(), card: (ref: string): CardInfo => {
    const type = new Map(Object.entries(types)).get(ref) ?? '';
    return { ...monster(ref), type, kind: new Map(Object.entries(contract.card_kinds)).get(type) ?? 'no such type' };
  } });

  // R-MECH-23: "Destroy: … move it to discard"; the owner, 2026-12-28: it
  // flies there. Each card to its own deck's pile (R-ZONE-06): a trinket
  // and the Lost Soul are loot, a curse and a killed monster's soul are
  // from the monster deck.
  it.each([
    ['an item', 'Active Treasure Card', 'treasure'],
    ['a trinket', 'Trinket Card', 'loot'],
    ['a curse', 'Curse Card', 'monster'],
    ["a monster's soul", 'Boss Card', 'monster'],
    ['the Lost Soul', 'Lost Soul Card', 'loot'],
    ["a room's soul", 'Room Card', 'room'],
  ])('flies %s that is destroyed to its discard (37.30)', (_, type, pile) => {
    const e: GameEvent = { kind: 'destroyed', player: 1, object: 90, card: 'x', prev: 12 };
    expect(effectsFor([e], typed({ x: type }))).toEqual([
      { kind: 'fly', from: ['obj-12', 'player-1', `deck-${pile}`], to: [`discard-${pile}`], card: 'x', back: pile, lifts: 12, object: 90 },
    ]);
  });

  it('flies a destroyed shop item from its slot to the treasure discard (37.30)', () => {
    const e: GameEvent = { kind: 'destroyed', player: -1, object: 91, card: 'the_d20', prev: 13 };
    expect(effectsFor([e], typed({ the_d20: 'Active Treasure Card' }))).toEqual([
      { kind: 'fly', from: ['obj-13', 'deck-treasure'], to: ['discard-treasure'], card: 'the_d20', back: 'treasure', lifts: 13, object: 91 },
    ]);
  });

  // A bonus soul has no deck; a monster from outside the game (R-CARD-40)
  // goes back there: no pile takes them, so they fade (owner, 2026-12-28).
  it('fades a destroyed card that no pile takes (37.30)', () => {
    const c = typed({ soul_of_envy: 'Bonus Soul Card', the_harbingers: 'Outside Card' });
    const bonus: GameEvent = { kind: 'destroyed', player: 0, object: 92, card: 'soul_of_envy', prev: 14 };
    const outside: GameEvent = { kind: 'destroyed', player: 1, object: 93, card: 'the_harbingers', prev: 15 };
    expect(effectsFor([bonus, outside], c)).toEqual([{ kind: 'leave', at: [['obj-14'], ['obj-15']] }]);
    // Killed with no soul to give, The Harbingers fade where they died.
    const before = (id: number) => (id === 40 ? 'monster-slot-0' : undefined);
    const died: GameEvent = { kind: 'died', player: -1, object: 94, card: 'the_harbingers', prev: 40 };
    const discarded: GameEvent = { kind: 'discarded', player: -1, object: 95, card: 'the_harbingers', prev: 94 };
    expect(effectsFor([died, discarded], { ...c, before })).toEqual([
      { kind: 'deaths', at: [['obj-40']] },
      { kind: 'leave', at: [['obj-40']] },
    ]);
  });

  // Punching Bag: "This item can be attacked." It dies, so it is destroyed
  // (R-MECH-05, R-MECH-24); the pile takes it after its rewards
  // (R-DEATH-06, R-DEATH-08). One card, one motion (ADR 012).
  it('flies an attackable item that died once, when its pile takes it (37.30)', () => {
    const c = typed({ punching_bag: 'Passive Treasure Card' });
    const died: GameEvent[] = [
      { kind: 'object_died', player: -1, object: 93, card: 'punching_bag', prev: 15, text: 'item' },
      { kind: 'destroyed', player: 1, object: 93, card: 'punching_bag', prev: 15 },
    ];
    const discarded: GameEvent = { kind: 'discarded', player: -1, object: 96, card: 'punching_bag', prev: 93 };
    // Its owner's area, when a view drawn in between has the item no more.
    const fly = { kind: 'fly', from: ['obj-15', 'player-1'], to: ['discard-treasure'], card: 'punching_bag', back: 'treasure', lifts: 15, object: 96 };
    expect(effectsFor([...died, discarded], c)).toEqual([fly]);
    expect(effectsFor(died, c)).toEqual([]);
    expect(effectsFor([discarded], c)).toEqual([fly]);
    expect(c.diedAt.size).toBe(0);
    // Destroyed alive, by a card: it is in the pile at once.
    expect(effectsFor([{ kind: 'destroyed', player: 1, object: 97, card: 'punching_bag', prev: 16 }], c)).toHaveLength(1);
  });

  // Gus, a room that can be attacked: as a dead monster (19.73).
  it('flies a room that died from its slot to its discard, or as a soul (37.30)', () => {
    const c = { ...typed({ gus: 'Room Card' }), before: (id: number) => (id === 20 ? 'room-slot-0' : undefined) };
    const died: GameEvent = { kind: 'object_died', player: -1, object: 98, card: 'gus', prev: 20, text: 'room' };
    const fly = { kind: 'fly', from: ['room-slot-0'], card: 'gus', back: 'room', lifts: 20, object: 99 };
    expect(effectsFor([died, { kind: 'discarded', player: -1, object: 99, card: 'gus', prev: 98 }], c)).toEqual([{ ...fly, to: ['discard-room'] }]);
    expect(effectsFor([died, { kind: 'gained_soul', player: 1, object: 99, card: 'gus', prev: 98 }], c)).toEqual([{ ...fly, to: ['player-1'], sound: 'soulGain' }]);
  });

  it('moves a card by the kind Go sends; one with none moves to no pile, it fades (FR-74, 37.30)', () => {
    const typed = (kind: string) => ({ ...ctx, card: (ref: string): CardInfo => ({ ...monster(ref), kind }) });
    const e: GameEvent = { kind: 'card_revealed', player: -1, object: 50, card: 'the_harbingers' };
    expect(effectsFor([e], typed('monster'))).toMatchObject([
      { kind: 'reveal', deck: ['deck-monster'] },
      { kind: 'place', from: ['deck-monster'], to: ['monster-slot-1'], back: 'monster' },
    ]);
    expect(effectsFor([e, { kind: 'discarded', player: -1, object: 51, prev: 50, card: 'the_rule' }], typed(''))).toEqual([{ kind: 'leave', at: [['obj-50']] }]);
    // A card this app has no data for is guessed to be nothing; one from a
    // hand has no place to fade in.
    expect(effectsFor([{ kind: 'discarded', player: 0, object: 52, card: 'zz_future' }], { ...ctx, card: () => undefined })).toEqual([]);
  });

  // Dogma: "put a card named The Harbingers from outside the game into a
  // monster slot" (R-ZONE-15): from no deck. The events are the engine's
  // (cards/r/outside_game_test.go).
  it('brings a card from outside the game from no deck (37.26)', () => {
    const c = { ...ctx, card: monster };
    const harbingers: GameEvent = { kind: 'card_revealed', player: -1, object: 50, card: 'the_harbingers', text: 'outside the game' };
    expect(effectsFor([harbingers], c)).toEqual([{ kind: 'reveal', card: 'the_harbingers', deck: [], object: 50 }]);
    // Friendly Ball: "Put a monster from under this in a monster slot".
    const caught: GameEvent = { kind: 'card_revealed', player: -1, object: 50, card: 'leech', source: 33, text: 'outside the game' };
    expect(effectsFor([caught], c)).toMatchObject([
      { kind: 'reveal', deck: ['obj-33'] },
      { kind: 'place', from: ['obj-33'], to: ['monster-slot-1'] },
    ]);
  });

  // R-CARD-40: The Harbingers "put into discard, it leaves the game". One
  // that died lies in its slot under its old number (19.73).
  it('fades The Harbingers when it is discarded, dead or not (37.26)', () => {
    const c = { ...ctx, card: monster, diedAt: new Map([[90, { zone: 'monster-slot-2', object: 40 }]]) };
    const gone = (prev: number): GameEvent => ({ kind: 'discarded', player: -1, object: 95, prev, card: 'the_harbingers', text: 'outside the game' });
    expect(effectsFor([gone(41)], c)).toEqual([{ kind: 'leave', at: [['obj-41']] }]);
    expect(effectsFor([gone(90)], c)).toEqual([{ kind: 'leave', at: [['obj-40']] }]);
    expect(c.diedAt.size).toBe(0);
  });

  // The Clicker: "Replace … your starting item with the chosen card's
  // starting item", from outside the game (R-ZONE-15); Eden's, at the
  // start of the game, comes from the treasure deck (R-SETUP-07).
  it("flies Eden's starting item from the deck, not The Clicker's (37.26)", () => {
    const item: GameEvent = { kind: 'gained_treasure', player: 0, object: 95, card: 'bloody_heart', text: 'starting item' };
    const dealt = (player: number): GameEvent => ({ kind: 'character_dealt', player, object: 94, card: 'samson', prev: 1, text: 'replaced' });
    expect(effectsFor([dealt(0), item], ctx)).toEqual([{ kind: 'leave', at: [['obj-1']] }]);
    expect(effectsFor([item], ctx)).toMatchObject([{ kind: 'fly', from: ['choice-kept-0', 'deck-treasure'] }]);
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

describe('curseSlot', () => {
  it('finds the monster slot a curse tops, and its object (37.22)', () => {
    const view = { monsters: [{ top: { id: 7, card: 'gaper' } }, { top: { id: 9, card: 'curse_of_loss' } }] } as unknown as GameView;
    expect(curseSlot(view, 'curse_of_loss')).toEqual({ zone: 'monster-slot-1', object: 9 });
    expect(curseSlot(view, 'curse_of_pain')).toBeUndefined();
  });

  // How the Krampus Stole Christmas: the minions come from the monster
  // deck, a curse too; a recorded game had one in the fourth minion slot.
  it('finds a curse among a challenge\'s minions', () => {
    const view = { monsters: [{ top: { id: 7, card: 'gaper' } }], minions: [{ top: { id: 30, card: 'portal' } }, { top: { id: 32, card: 'curse_of_the_blind' } }] } as unknown as GameView;
    expect(curseSlot(view, 'curse_of_the_blind')).toEqual({ zone: 'minion-slot-1', object: 32 });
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

describe('effectKinds (FR-68)', () => {
  // sample: an event of a kind that plays; others need only their kind,
  // a player, a card and an amount.
  const sample = new Map<string, Partial<GameEvent>>([
    ['character_dealt', { text: 'replaced', prev: 3 }],
    ['deck_bottom', { text: 'loot deck' }],
    ['gained_soul', { prev: 9 }],
    ['gave_cents', { by: 1 }],
    ['purchased', { card: 'the_d6' }],
    ['top_choice', { text: 'loot deck top' }],
  ]);
  const shopBefore = () => ({ zone: 'shop-slot-0', object: 44 });
  const table = { ...ctx, card: monster, shopBefore };

  it('names an effect or a reason for every engine event kind', () => {
    expect(Object.keys(effectKinds).sort()).toEqual(kindList.split('\n').filter(Boolean));
    for (const [kind, why] of Object.entries(effectKinds)) {
      expect(why, kind).not.toBe('');
    }
  });

  it('plays an effect for every kind that says so, and none for another', () => {
    for (const [kind, why] of Object.entries(effectKinds)) {
      const effects = effectsFor([{ kind, player: 1, object: 60, card: 'gaper', amount: 1, ...sample.get(kind) }], table);
      expect(effects.length > 0, kind).toBe(why === 'effect');
    }
  });
});
