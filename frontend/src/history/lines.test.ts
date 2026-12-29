import { describe, expect, it } from 'vitest';
import kindList from '../../../.cache/engine/testdata/event_kinds.txt?raw';
import type { GameEvent, StackItem } from '../protocol';
import { StackKind, stackLine } from '../stack';
import { entriesFor, n, view } from './fixture';
import { historyKinds, stepName } from './lines';

describe('entriesFor', () => {
  it('keeps every first-player die, a tie and who goes first (15.43)', () => {
    const entries = entriesFor(
      [
        { kind: 'dice_rolled', player: 0, amount: 2, text: 'first', label: { key: 'event.first_player_roll' } },
        { kind: 'dice_rolled', player: 1, amount: 2, text: 'first', label: { key: 'event.first_player_roll' } },
        { kind: 'first_roll_tied', player: -1, amount: 2, text: '0,1' },
        { kind: 'dice_rolled', player: 1, amount: 1, text: 'first', label: { key: 'event.first_player_roll' } },
        { kind: 'first_player', player: 1, amount: 1 },
      ],
      0,
      0,
      n,
      0,
    );
    expect(entries.map((e) => e.text)).toEqual([
      'You roll 2 for the first player',
      'Bo rolls 2 for the first player',
      'Tie at 2: You and Bo roll again',
      'Bo rolls 1 for the first player',
      'Bo goes first — rolled 1',
    ]);
    expect(entriesFor([{ kind: 'first_player', player: 2, card: 'cain', text: 'character' }], 1, 0, n, 0)).toEqual([
      { key: 0, turn: 1, icon: '①', text: 'Cy goes first — CAIN', card: 'cain' },
    ]);
    // Other rolls are in their stack item's entry.
    expect(entriesFor([{ kind: 'dice_rolled', player: 0, amount: 4, label: { key: 'event.attack_roll' } }], 1, 0, n, 0)).toEqual([]);
  });

  it('makes one entry per resolved stack item and marks turns', () => {
    const entries = entriesFor(
      [
        { kind: 'turn_started', player: 1, amount: 4 },
        { kind: 'passed_priority', player: 0 },
        { kind: 'stack_resolved', player: 1, object: 7, card: 'a_dime' },
        { kind: 'stack_resolved', player: 1, object: 8, amount: 5, label: { key: 'event.attack_roll' } },
      ],
      3,
      0,
      n,
      10,
    );
    expect(entries).toEqual([
      { key: 10, turn: 4, icon: '▶', text: 'Turn 4: Bo' },
      { key: 11, turn: 4, icon: '✦', text: 'A_DIME', card: 'a_dime', headline: true },
      { key: 12, turn: 4, icon: '✦', text: 'Roll — attack roll (rolled 5)', headline: true },
    ]);
  });

  it('keeps the resolved stack item for the strip (15.22)', () => {
    const item = { id: 3, kind: 0, controller: 1, source: 7, card: 'a_dime', target: { player: 0 }, ability: { card: 'a_dime', index: 0 }, roll_for: { card: '', index: 0 } };
    const [entry] = entriesFor([{ kind: 'stack_resolved', player: 1, object: 7, card: 'a_dime', stack_id: 3, item }], 1, 0, n, 0);
    expect(entry?.item).toEqual(item);
    expect(entriesFor([{ kind: 'looted', player: 0, card: 'a_dime' }], 1, 0, n, 0)[0]?.item).toBeUndefined();
  });

  it('shows a changed roll result next to its die', () => {
    const item = { id: 3, kind: 3, controller: 1, source: 0, roll: 6, attack: true, target: { player: 0 }, ability: { card: '', index: 0 }, roll_for: { card: '', index: 0 } };
    const [changed] = entriesFor(
      [
        { kind: 'stack_resolved', player: 1, amount: 6, label: { key: 'event.attack_roll' }, stack_id: 3, item },
        { kind: 'roll_resolved', player: 1, amount: 4, text: 'attack' },
      ],
      1,
      0,
      n,
      0,
    );
    expect(changed?.text).toBe('Attack: Bo rolls 6 → 4');
    expect(changed?.item?.roll).toBe(4);
    expect(item.roll).toBe(6);
    const [same] = entriesFor(
      [
        { kind: 'stack_resolved', player: 1, amount: 6, label: { key: 'event.attack_roll' } },
        { kind: 'roll_resolved', player: 1, amount: 6, text: 'attack' },
      ],
      1,
      0,
      n,
      0,
    );
    expect(same?.text).toBe('Roll — attack roll (rolled 6)');
  });

  it('names what changed a roll (15.94)', () => {
    const item = { id: 3, kind: 3, controller: 1, source: 0, roll: 1, attack: true, target: { player: 0 }, ability: { card: '', index: 0 }, roll_for: { card: '', index: 0 } };
    const meat = { stat: 'attack_roll' as const, source: 5, card: 'meat', amount: 1, lasts: 'in_play' as const };
    const [changed] = entriesFor(
      [
        { kind: 'stack_resolved', player: 1, amount: 1, label: { key: 'event.attack_roll' }, stack_id: 3, item },
        { kind: 'roll_resolved', player: 1, amount: 2, text: 'attack', sources: [meat] },
      ],
      1,
      0,
      n,
      0,
    );
    expect(changed?.text).toBe(`Attack: Bo rolls 1 → 2 (+1 ${n.card('meat')})`);
  });

  it("says what a card-less stack item did, in the strip's words (19.52)", () => {
    const none = { card: '', index: 0 };
    const base = { id: 7, controller: 1, source: 0, ability: none, roll_for: none };
    const gaper = { player: -1, object: 9 };
    const items: StackItem[] = [
      { ...base, kind: StackKind.damage, amount: 2, label: { key: 'event.damage' }, target: gaper },
      { ...base, kind: StackKind.damage, controller: -1, amount: 1, label: { key: 'event.damage' }, source_card: 'gaper', target: { player: 1, is_player: true } },
      { ...base, kind: StackKind.death, controller: -1, label: { key: 'event.death' }, target: gaper },
      { ...base, kind: StackKind.penalty, controller: -1, label: { key: 'event.death_penalty' }, target: { player: 1, is_player: true } },
      { ...base, kind: StackKind.deathStep, controller: -1, label: { key: 'event.soul' }, target: gaper },
      { ...base, kind: StackKind.roll, roll: 5, attack: true, label: { key: 'event.attack_roll' }, target: gaper },
      { ...base, kind: StackKind.roll, roll: 3, label: { key: 'event.roll' }, target: { player: -1 } },
    ];
    for (const item of items) {
      const [entry] = entriesFor([{ kind: 'stack_resolved', player: item.controller, amount: item.roll, ...(item.label ? { label: item.label } : {}), stack_id: 7, item }], 1, 0, n, 0);
      expect(entry?.text).toBe(stackLine(item, view, n));
      expect(entry?.text).not.toMatch(/^Roll/);
    }
    expect(entriesFor([{ kind: 'stack_resolved', player: 1, text: 'damage', item: items[0] }], 1, 0, n, 0)[0]?.text).toBe('Bo deals 2 damage to GAPER');
  });

  it('keeps hidden loots hidden', () => {
    const mine = entriesFor([{ kind: 'looted', player: 0, card: 'a_dime', private: true }], 1, 0, n, 0);
    const theirs = entriesFor([{ kind: 'looted', player: 1, private: true }], 1, 0, n, 0);
    expect(mine[0]?.text).toBe('You loot A_DIME');
    expect(theirs[0]?.text).toBe('Bo loots a card');
    expect(theirs[0]?.card).toBeUndefined();
  });

  it('shows a stolen card to the thief and the victim only (V-14)', () => {
    const shown = { kind: 'gave_card', player: 1, card: 'bomb', text: '0', private: true, seen_by: [0] };
    const hidden = { kind: 'gave_card', player: 1, text: '2', private: true, seen_by: [2] };
    expect(entriesFor([shown], 1, 1, n, 0)[0]?.text).toBe('You get BOMB from Ann');
    expect(entriesFor([shown], 1, 0, n, 0)[0]?.text).toBe('Bo gets your BOMB');
    const other = entriesFor([hidden], 1, 0, n, 0).at(0);
    expect(other?.text).toBe('Bo gets a card from Cy');
    expect(other?.card).toBeUndefined();
  });

  it('tells everyone a top card was kept or put on the bottom, the card only to the chooser (19.90)', () => {
    const events = [
      { kind: 'top_choice', player: 0, object: 9, card: 'a_dime', private: true, text: 'loot deck bottom' },
      { kind: 'top_choice', player: 0, object: 9, card: 'a_dime', private: true, text: 'loot deck top' },
      { kind: 'top_choice', player: 1, private: true, text: 'treasure deck bottom' },
      { kind: 'top_choice', player: 1, private: true, text: 'monster deck top' },
    ];
    expect(entriesFor(events, 1, 0, n, 0).map((e) => e.text)).toEqual([
      'You put A_DIME on the bottom',
      'You keep A_DIME on top',
      'Bo puts the top treasure card on the bottom',
      'Bo keeps the top monster card on top',
    ]);
  });

  // Sack Head: "Look at the top card of a deck. You may put that card on
  // the bottom of that deck." XII. The Hanged Man looks at each deck.
  it('names the room deck too, and top or bottom (37.9)', () => {
    const events = [
      { kind: 'top_choice', player: 1, private: true, text: 'room deck top' },
      { kind: 'top_choice', player: 1, private: true, text: 'room deck bottom' },
      { kind: 'top_choice', player: 1, private: true, text: 'loot deck top' },
    ];
    expect(entriesFor(events, 1, 0, n, 0).map((e) => e.text)).toEqual([
      'Bo keeps the top room card on top',
      'Bo puts the top room card on the bottom',
      'Bo keeps the top loot card on top',
    ]);
  });

  // Q-60: "becomes a soul" is not gaining a soul. The words are the
  // owner's (step 37, question 6); the icon stays.
  it('says that an item becomes a soul, for its player and the others (Q-60, FR-75)', () => {
    const events = [
      { kind: 'gained_soul', player: 0, object: 8, card: 'the_chest', text: 'became' },
      { kind: 'gained_soul', player: 1, object: 9, card: 'the_bone', text: 'became' },
    ];
    expect(entriesFor(events, 1, 0, n, 0)).toMatchObject([
      { icon: '♥', text: 'THE_CHEST becomes a soul', card: 'the_chest' },
      { icon: '♥', text: 'THE_BONE becomes a soul', card: 'the_bone' },
    ]);
  });

  // The Clicker: "Replace your character with it and your starting item
  // with the chosen card's starting item." The old ones go outside the
  // game (R-ZONE-13), so nobody discards them.
  it('tells no discard for a card that leaves the game (FR-76)', () => {
    const events = [
      { kind: 'discarded', player: 0, card: 'the_d6', text: 'outside the game', prev: 1 },
      { kind: 'character_dealt', player: 0, object: 94, card: 'samson', text: 'replaced' },
      { kind: 'gained_treasure', player: 0, object: 95, card: 'blood_lust', text: 'starting item' },
    ];
    expect(entriesFor(events, 1, 0, n, 0).map((e) => e.text)).toEqual(['You start with BLOOD_LUST']);
  });

  it('names each shuffled deck, but not the setup shuffles (19.178)', () => {
    const events = [
      { kind: 'shuffled', player: -1, text: 'monster deck' },
      { kind: 'shuffled', player: -1, text: 'treasure deck' },
    ];
    expect(entriesFor(events, 1, 0, n, 0).map((e) => e.text)).toEqual(['The monster deck is shuffled', 'The treasure deck is shuffled']);
    const setup = [{ kind: 'shuffled', player: -1, text: 'loot deck' }, { kind: 'character_dealt', player: 0, object: 3, card: 'isaac' }];
    expect(entriesFor(setup, 0, 0, n, 0)).toEqual([]);
  });
});

describe('stepName', () => {
  // R-TURN-12: the room step, between the hand size and the cleanup; Go
  // lists it last, as 8.
  it('names every turn step (FR-77)', () => {
    expect(Array.from({ length: 9 }, (_, i) => stepName(i))).toEqual(['Recharge', 'Start of turn', 'Loot', 'Loot', 'Action', 'End of turn', 'Hand size', 'Cleanup', 'Room']);
  });

  it('names the turn steps', () => {
    expect(stepName(4)).toBe('Action');
    expect(stepName(99)).toBe('');
  });
});

describe('historyKinds', () => {
  const kinds = kindList.split('\n').filter(Boolean);
  // sample: an event of a told kind that gives a line; others need only
  // their kind and a player.
  const sample = new Map<string, Partial<GameEvent>>([
    ['dice_rolled', { text: 'first', label: { key: 'event.first_player_roll' }, amount: 3 }],
    ['present_counters', { player: -1, text: 'cents', amount: -4 }],
    ['player_counters', { text: 'fear', amount: 1 }],
    ['counters', { player: -1, text: 'trick', amount: -1 }],
    ['boosted', { text: 'damage taken', amount: 1 }],
    ['rewards_changed', { player: -1, text: 'set cents', amount: 1 }],
    ['abilities_gained', { text: 'leech' }],
  ]);

  it('tells or skips every engine event kind, with a reason (15.88)', () => {
    expect(Object.keys(historyKinds).sort()).toEqual(kinds);
    for (const [kind, why] of Object.entries(historyKinds)) {
      expect(why, kind).not.toBe('');
    }
  });

  it('gives a line for every told kind and none for a skipped one', () => {
    for (const [kind, why] of Object.entries(historyKinds)) {
      const lines = entriesFor([{ kind, player: 1, card: 'gaper', amount: 1, ...sample.get(kind) }], 1, 0, n, 0);
      if (why === 'line') {
        expect(lines.length, kind).toBeGreaterThan(0);
      } else if (kind !== 'roll_resolved') {
        expect(lines, kind).toEqual([]);
      }
    }
  });

  it('tells the Krampus presents, minions and forgone rewards (14.22)', () => {
    const lines = entriesFor(
      [
        { kind: 'present_counters', player: -1, text: 'loot', amount: -2 },
        { kind: 'present_destroyed', player: -1, text: 'loot', card: 'the_d6' },
        { kind: 'minion_arrived', player: -1, card: 'gaper' },
        { kind: 'forgone', player: 1, text: 'cents', amount: 3 },
        { kind: 'present_counters', player: 1, text: 'cents', amount: 3 },
        { kind: 'presents_flipped', player: -1, amount: 3 },
        { kind: 'present_given', player: 0, text: 'soul', card: 'the_d20' },
      ],
      1,
      0,
      n,
      0,
    );
    expect(lines.map((e) => e.text)).toEqual([
      'The loot present loses 2 counters',
      'The loot present is destroyed: it was THE_D6',
      'GAPER comes as a minion',
      'Bo forgoes it: 3 counters on the ¢ present',
      'Happy Holidays! The presents open',
      'You gain the soul present: THE_D20',
    ]);
  });

  it('tells Trick or Treat fear, trick counters and attack-start rolls (14.32)', () => {
    const lines = entriesFor(
      [
        { kind: 'player_counters', player: 1, text: 'fear', amount: 1 },
        { kind: 'player_counters', player: 0, text: 'fear', amount: -1 },
        { kind: 'player_counters', player: 1, text: 'gold', amount: 2 },
        { kind: 'counters', player: -1, card: 'mischievous_the_haunt_norm', text: 'trick', amount: -1 },
        { kind: 'counters', player: 1, card: 'gaper', text: '', amount: 2 },
        { kind: 'boosted', player: 0, text: 'damage taken', amount: 1 },
        { kind: 'boosted', player: 0, text: 'ATK', amount: 1 },
        { kind: 'rewards_changed', player: -1, card: 'gaper', text: 'set cents', amount: 1 },
        { kind: 'rewards_changed', player: -1, card: 'gaper', text: 'add cents', amount: 3 },
        { kind: 'rewards_changed', player: -1, card: 'gaper', text: 'add loot', amount: 1 },
        { kind: 'rewards_changed', player: -1, card: 'gaper', text: 'add treasure', amount: 1 },
        { kind: 'abilities_gained', player: 0, card: 'gaper', text: 'leech' },
      ],
      1,
      0,
      n,
      0,
    );
    expect(lines.map((e) => e.text)).toEqual([
      'Bo gets 1 fear counter',
      'You lose 1 fear counter',
      'MISCHIEVOUS_THE_HAUNT_NORM loses 1 trick counter',
      'Damage you take is up by 1 this turn',
      "GAPER's rewards become 1¢ this turn",
      "GAPER's rewards get 3¢ more this turn",
      "GAPER's rewards get loot 1 more this turn",
      "GAPER's rewards get 1 treasure more this turn",
      'GAPER gains the abilities of LEECH this turn',
    ]);
  });

  it('names who attacks, buys and kills, as headlines', () => {
    const lines = entriesFor(
      [
        { kind: 'attack_declared', player: 1 },
        { kind: 'attack_target', player: 1, object: 5, card: 'gaper' },
        { kind: 'died', player: -1, object: 9, card: 'gaper', prev: 5, by: 2 },
        { kind: 'rewards_gained', player: 1, object: 9, card: 'gaper' },
        { kind: 'gained_cents', player: 1, amount: 3 },
        { kind: 'purchase_declared', player: 1 },
        { kind: 'purchased', player: 1, object: 12, card: 'spoon_bender' },
        { kind: 'gained_item', player: 1, object: 12, card: 'spoon_bender' },
      ],
      1,
      0,
      n,
      0,
    );
    expect(lines.map((e) => [e.text, e.headline ?? false])).toEqual([
      ['Bo declares an attack', false],
      ['Bo attacks GAPER', false],
      ['Bo kills GAPER', true],
      ['Bo gains the rewards of GAPER', false],
      ['Bo gains 3¢', false],
      ['Bo declares a purchase', false],
      ['Bo buys SPOON_BENDER', true],
    ]);
    expect(lines[6]?.card).toBe('spoon_bender');
    expect(lines.map((e) => e.badge)).toEqual([undefined, undefined, 'kill', undefined, undefined, undefined, 'buy']);
  });

  it('turns a resolved death into the kill, once, with the dead card (15.89)', () => {
    const none = { card: '', index: 0 };
    const death = { id: 7, kind: 5, controller: -1, source: 0, text: 'death', target: { player: -1, object: 5 }, ability: none, roll_for: none };
    const lines = entriesFor(
      [
        { kind: 'stack_resolved', player: -1, text: 'death', stack_id: 7, item: death },
        { kind: 'died', player: -1, object: 9, card: 'gaper', prev: 5, by: 2 },
      ],
      1,
      0,
      n,
      0,
    );
    expect(lines).toEqual([
      {
        key: 0,
        turn: 1,
        icon: '☠',
        text: 'Bo kills GAPER',
        card: 'gaper',
        item: death,
        headline: true,
        badge: 'kill',
        from: 'cain',
        outcome: [{ text: 'GAPER', card: 'gaper', mark: 'death' }],
        owner: 1,
      },
    ]);
    // A player's death item ends only that player's death.
    const mine = { ...death, target: { player: 0, is_player: true } };
    const two = entriesFor(
      [
        { kind: 'stack_resolved', player: -1, text: 'death', stack_id: 7, item: mine },
        { kind: 'died', player: 1, object: 2, card: 'cain' },
      ],
      1,
      0,
      n,
      0,
    );
    expect(two.map((e) => [e.text, e.badge])).toEqual([
      ['Ann dies', undefined],
      ['Bo dies', 'kill'],
    ]);
  });

  it('gives a bought treasure deck top one line, though its gain comes first', () => {
    const lines = entriesFor(
      [
        { kind: 'gained_treasure', player: 0, object: 4, card: 'the_d6' },
        { kind: 'gained_item', player: 0, object: 4, card: 'the_d6' },
        { kind: 'entered_play', player: 0, object: 4, card: 'the_d6' },
        { kind: 'purchased', player: 0, object: 4, card: 'the_d6', text: 'treasure deck' },
      ],
      1,
      0,
      n,
      0,
    );
    expect(lines.map((e) => e.text)).toEqual(['You buy THE_D6 from the treasure deck']);
  });

  it('names gains, thefts and losses once each', () => {
    const lines = entriesFor(
      [
        { kind: 'gained_treasure', player: 0, object: 4, card: 'the_d6' },
        { kind: 'gained_item', player: 0, object: 4, card: 'the_d6' },
        { kind: 'gained_treasure', player: 1, object: 6, card: 'sack', text: 'stolen' },
        { kind: 'stole', player: 1, amount: 2, text: '0' },
        { kind: 'gave_cents', player: 0, amount: 1, by: 3 },
        { kind: 'lost_cents', player: 2, amount: 4 },
        { kind: 'gained_soul', player: 2, object: 8, card: 'gaper' },
        { kind: 'gained_soul', player: 0, object: 9, card: 'greed', text: 'bonus soul' },
        { kind: 'purchase_failed', player: 0, amount: 10 },
      ],
      1,
      0,
      n,
      0,
    );
    expect(lines.map((e) => e.text)).toEqual([
      'You gain THE_D6',
      'Bo steals SACK',
      'Bo steals 2¢ from you',
      'You give 1¢ to Cy',
      'Cy loses 4¢',
      'Cy gains the soul of GAPER',
      'You gain the bonus soul GREED',
      "You can't buy: the price is 10¢",
    ]);
  });

  it('tells offers of ¢ and their answers from each side (ADR 041)', () => {
    const events = [
      { kind: 'gift_offered', player: 0, amount: 3, by: 2 },
      { kind: 'gift_declined', player: 0, amount: 3, by: 2 },
      { kind: 'gift_offered', player: 0, amount: 2, by: 2 },
      { kind: 'gave_cents', player: 0, amount: 2, by: 2 },
    ];
    const seen = (you: number) => entriesFor(events, 1, you, n, 0).map((e) => e.text);
    expect(seen(0)).toEqual(['You offer 3¢ to Bo', 'Bo declines your 3¢', 'You offer 2¢ to Bo', 'You give 2¢ to Bo']);
    expect(seen(1)).toEqual(['Ann offers you 3¢', "You decline Ann's 3¢", 'Ann offers you 2¢', 'Ann gives 2¢ to you']);
    expect(seen(2)).toEqual(['Ann offers 3¢ to Bo', "Bo declines Ann's 3¢", 'Ann offers 2¢ to Bo', 'Ann gives 2¢ to Bo']);
  });

  it('names deaths, a destroyed item once, fizzles and cancels', () => {
    const lines = entriesFor(
      [
        { kind: 'died', player: 1, object: 2, card: 'cain', by: 1 },
        { kind: 'died', player: 0, object: 3, card: 'isaac' },
        { kind: 'object_died', player: -1, object: 20, card: 'guppys_head', prev: 7, text: 'item', by: 2 },
        { kind: 'destroyed', player: 1, object: 20, card: 'guppys_head', prev: 7 },
        { kind: 'destroyed', player: 1, object: 21, card: 'sack', prev: 8 },
        { kind: 'fizzled', player: 1, object: 5, card: 'bomb' },
        { kind: 'cancelled', player: 1, object: 5, card: 'bomb' },
        { kind: 'penalty_paid', player: 1 },
      ],
      1,
      0,
      n,
      0,
    );
    expect(lines.map((e) => e.text)).toEqual([
      'You kill Bo',
      'You die',
      'Bo destroys GUPPYS_HEAD',
      'SACK is destroyed',
      'BOMB fizzles: its target is gone',
      'BOMB is cancelled',
      'Bo pays the death penalty',
    ]);
  });

  it("shows a stack card's discard only as its resolved line", () => {
    const events = [
      { kind: 'discarded', player: 1, object: 30, card: 'bomb', text: 'stack' },
      { kind: 'discarded', player: 1, object: 31, card: 'a_penny' },
    ];
    expect(entriesFor(events, 1, 0, n, 0).map((e) => e.text)).toEqual(['Bo discards A_PENNY']);
  });
});

describe('outcome', () => {
  const none = { card: '', index: 0 };
  const bomb: StackItem = { id: 3, kind: StackKind.loot, controller: 1, source: 40, card: 'bomb', target: { player: -1, object: 9 }, ability: { card: 'bomb', index: 0 }, roll_for: none };

  it('shows a played card, its target and what it gave right away (15.90)', () => {
    const penny: StackItem = { ...bomb, card: 'a_penny', target: { player: 1, is_player: true } };
    const [play] = entriesFor(
      [
        { kind: 'stack_resolved', player: 1, object: 40, card: 'a_penny', stack_id: 3, item: penny },
        { kind: 'gained_cents', player: 1, amount: 1 },
        { kind: 'looted', player: 1, private: true },
      ],
      1,
      0,
      n,
      0,
    );
    expect(play?.from).toBe('a_penny');
    expect(play?.outcome).toEqual([
      { text: 'Bo', card: 'cain' },
      { text: '+1¢', mark: 'cents', amount: 1 },
      { text: 'a loot card' },
    ]);
  });

  it('gives a later line to the newest headline: a trigger in the middle', () => {
    const trigger: StackItem = { ...bomb, id: 4, kind: StackKind.trigger, card: 'greed', target: { player: 0, is_player: true } };
    const lines = entriesFor(
      [
        { kind: 'stack_resolved', player: 1, object: 40, card: 'bomb', stack_id: 3, item: bomb },
        { kind: 'stack_added', player: 1 },
        { kind: 'gained_cents', player: 1, amount: 2 },
        { kind: 'stack_resolved', player: 1, object: 41, card: 'greed', stack_id: 4, item: trigger },
        { kind: 'lost_cents', player: 0, amount: 3 },
      ],
      1,
      0,
      n,
      0,
    );
    const [play, trig] = lines.filter((e) => e.headline);
    expect(play?.outcome).toEqual([
      { text: 'GAPER', card: 'gaper' },
      { text: '+2¢', mark: 'cents', amount: 2 },
    ]);
    expect(trig?.outcome).toEqual([
      { text: 'Ann', card: 'isaac' },
      { text: '−3¢', mark: 'cents', amount: -3 },
    ]);
    // A new update starts with no headline: its gains go nowhere.
    expect(entriesFor([{ kind: 'gained_cents', player: 1, amount: 1 }], 1, 0, n, 0)[0]?.outcome).toBeUndefined();
  });

  it('shows damage from its dealer, a kill from its killer with the rewards, a buy from its buyer', () => {
    const hit: StackItem = { ...bomb, id: 5, kind: StackKind.damage, card: undefined, source: 0, amount: 2, target: { player: -1, object: 9 } };
    const [damage] = entriesFor([{ kind: 'stack_resolved', player: 1, text: 'damage', stack_id: 5, item: hit }], 1, 0, n, 0);
    expect(damage?.from).toBe('cain');
    expect(damage?.outcome).toEqual([{ text: 'GAPER', card: 'gaper', mark: 'damage', amount: 2 }]);

    const death: StackItem = { ...bomb, id: 6, kind: StackKind.death, controller: -1, card: undefined, source: 0, target: { player: -1, object: 9 } };
    const kill = entriesFor(
      [
        { kind: 'stack_resolved', player: -1, text: 'death', stack_id: 6, item: death },
        { kind: 'died', player: -1, object: 50, card: 'gaper', prev: 9, by: 2 },
        { kind: 'rewards_gained', player: 1, object: 50, card: 'gaper' },
        { kind: 'gained_cents', player: 1, amount: 1 },
        { kind: 'gained_soul', player: 1, object: 50, card: 'gaper' },
      ],
      1,
      0,
      n,
      0,
    ).find((e) => e.badge === 'kill');
    expect(kill?.from).toBe('cain');
    expect(kill?.outcome).toEqual([
      { text: 'GAPER', card: 'gaper', mark: 'death' },
      { text: '+1¢', mark: 'cents', amount: 1 },
      { text: 'GAPER', card: 'gaper' },
    ]);

    const [buy] = entriesFor(
      [
        { kind: 'purchased', player: 2, object: 12, card: 'spoon_bender' },
        { kind: 'gained_item', player: 2, object: 12, card: 'spoon_bender' },
      ],
      1,
      0,
      n,
      0,
    );
    expect(buy?.from).toBe('eve');
    expect(buy?.outcome).toEqual([{ text: 'SPOON_BENDER', card: 'spoon_bender' }]);
  });
});
