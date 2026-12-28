import { describe, expect, it } from 'vitest';
import {
  ActionKind,
  actionsFor,
  aimedOption,
  choiceTitle,
  endTurnLook,
  giveIntent,
  IntentKind,
  modeLines,
  orderIntent,
  outcomeLines,
  PromptKind,
  Purpose,
  sameTarget,
  shownByChoice,
  shownByChoices,
} from './actions';
import { plainNames, type Msg, type OutcomeView, type Update } from './protocol';

function update(partial: Partial<Update['view']>, allowed: Update['allowed']): Update {
  return {
    step: 1,
    events: [],
    allowed,
    seats: null,
    view: {
      players: [],
      shop: null,
      monsters: null,
      deck_sizes: [0, 0, 0, 0],
      discards: [null, null, null, null],
      discard_sizes: [0, 0, 0, 0],
      stack: null,
      turn: { active: 0, number: 1, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
      waiting: { kind: PromptKind.priority, player: 0 },
      ...partial,
    },
  };
}

// names shows card refs and seats as they are.
const names = { card: (ref: string) => ref, player: (p: number) => `P${String(p)}` };

// m is a server message; card and player are option messages.
const m = (key: string, args?: Msg['args']): Msg => (args ? { key, args } : { key });
const card = (ref: string) => m('ask.card', { card: { card: ref } });
const player = (p: number) => m('ask.player', { player: { player: p } });

describe('actionsFor', () => {
  it('turns allowed intents into buttons and card actions', () => {
    const a = actionsFor(
      update({}, [
        { player: 0, kind: IntentKind.endTurn },
        { player: 0, kind: IntentKind.attack },
        { player: 0, kind: IntentKind.purchase },
        { player: 0, kind: IntentKind.playLoot, objects: [7] },
        { player: 0, kind: IntentKind.activate, objects: [3] },
        { player: 0, kind: IntentKind.activate, objects: [4] },
        { player: 0, kind: IntentKind.activate, objects: [4], choice: 1 },
      ]),
      names,
    );
    expect(a.buttons).toEqual([]);
    expect(a.turn.endTurn?.kind).toBe(IntentKind.endTurn);
    expect(a.turn.idle).toBeUndefined();
    expect(a.turn.attack?.kind).toBe(IntentKind.attack);
    expect(a.turn.buy?.kind).toBe(IntentKind.purchase);
    expect(a.cards.get(7)?.map((x) => x.label)).toEqual(['Play']);
    expect(a.cards.get(3)?.map((x) => x.label)).toEqual(['Use']);
    expect(a.cards.get(4)?.map((x) => x.label)).toEqual(['Use ability 1', 'Use ability 2']);
    expect(a.choice).toBeNull();
  });

  it('gives each ability of a card with many its line (C-05)', () => {
    const bone = { id: 4, card: 'the_bone', charged: true, abilities: ['↷: Put a counter on this.', '', 'Remove 2: Deal 1.'] };
    const player = {
      id: 0,
      character: { id: 1, card: 'isaac', charged: true },
      hp: 2,
      atk: 1,
      cents: 0,
      souls: 0,
      in_play: [bone],
      hand_size: 0,
      loot_plays: 0,
      attacks: 0,
      purchases: 0,
    };
    const a = actionsFor(
      update({ players: [player] }, [
        { player: 0, kind: IntentKind.activate, objects: [4] },
        { player: 0, kind: IntentKind.activate, objects: [4], choice: 2 },
      ]),
      names,
    );
    expect(a.cards.get(4)?.map((x) => x.line)).toEqual(['↷: Put a counter on this.', 'Remove 2: Deal 1.']);
  });

  it('is idle when only passing or ending the turn is left', () => {
    const a = actionsFor(
      update({}, [
        { player: 0, kind: IntentKind.pass },
        { player: 0, kind: IntentKind.endTurn },
      ]),
      names,
    );
    expect(a.buttons.map((b) => b.label)).toEqual(['Pass']);
    expect(a.turn.idle).toBe(true);
    expect(a.turn.left).toBeUndefined();
  });

  it('lists the offers of ¢; they keep the turn idle (ADR 041, item 4)', () => {
    const a = actionsFor(
      update({}, [
        { player: 0, kind: IntentKind.pass },
        { player: 0, kind: IntentKind.endTurn },
        { player: 0, kind: IntentKind.give, choice: 1, amount: 3 },
        { player: 0, kind: IntentKind.give, choice: 2, amount: 3 },
      ]),
      names,
    );
    expect(a.give.map((g) => g.choice)).toEqual([1, 2]);
    expect(a.turn.idle).toBe(true);
    expect(a.cards.size).toBe(0);
  });

  it('lists what is left before ending the turn (V-46)', () => {
    const all = actionsFor(
      update({}, [
        { player: 0, kind: IntentKind.activate, objects: [3] },
        { player: 0, kind: IntentKind.playLoot, objects: [7] },
        { player: 0, kind: IntentKind.playLoot, objects: [8] },
        { player: 0, kind: IntentKind.purchase },
        { player: 0, kind: IntentKind.attack },
        { player: 0, kind: IntentKind.endTurn },
      ]),
      names,
    );
    expect(all.turn.left).toEqual(['Attack', 'Buy', 'Play loot', 'Use abilities']);
    const loot = actionsFor(
      update({}, [
        { player: 0, kind: IntentKind.playLoot, objects: [7] },
        { player: 0, kind: IntentKind.endTurn },
      ]),
      names,
    );
    expect(loot.turn.left).toEqual(['Play loot']);
    const notMine = actionsFor(update({}, [{ player: 0, kind: IntentKind.playLoot, objects: [7] }]), names);
    expect(notMine.turn.left).toBeUndefined();
  });

  it('offers nothing when it is not the viewer’s move', () => {
    const a = actionsFor(update({}, null), names);
    expect(a.buttons).toEqual([]);
    expect(a.turn).toEqual({});
    expect(a.cards.size).toBe(0);
  });

  it('builds a choice with cards and table targets', () => {
    const a = actionsFor(
      update(
        {
          waiting: { kind: PromptKind.choose, player: 0, purpose: 1, options: [card('gaper'), m('ask.deck.monster')] },
          options: [
            { object: 42, player: -1 },
            { player: -1, deck: true },
          ],
        },
        [
          { player: 0, kind: IntentKind.choose },
          { player: 0, kind: IntentKind.choose, choice: 1 },
        ],
      ),
      names,
    );
    expect(a.choice).toEqual({
      title: 'Choose what to attack',
      purpose: 1,
      options: [
        {
          label: 'gaper',
          card: 'gaper',
          target: { object: 42, player: -1 },
          intent: { player: 0, kind: IntentKind.choose },
        },
        {
          label: 'monster deck',
          // The option is the monster deck: it shows as its back (20.26).
          pile: { kind: 'monster', discard: false },
          target: { player: -1, deck: true },
          intent: { player: 0, kind: IntentKind.choose, choice: 1 },
        },
      ],
    });
  });

  it('uses the question as the title of an answer', () => {
    const a = actionsFor(
      update({ waiting: { kind: PromptKind.choose, player: 0, purpose: 9, options: [m('ask.yes'), m('ask.no')], text: m('card.the_mirror.pay_hp_down_to_1') } }, [
        { player: 0, kind: IntentKind.choose },
      ]),
      names,
    );
    expect(a.choice?.title).toBe('Pay HP down to 1?');
  });

  it('asks for a discard of a set count', () => {
    const a = actionsFor(
      update({ waiting: { kind: PromptKind.discard, player: 0, count: 2 } }, [
        { player: 0, kind: IntentKind.discard, objects: [5, 6, 7] },
      ]),
      names,
    );
    expect(a.discard).toMatchObject({ count: 2, from: [5, 6, 7] });
  });

  it('asks for an order with the question as its title (19.16)', () => {
    const intent = { player: 0, kind: IntentKind.order, objects: [5, 6, 7] };
    const a = actionsFor(update({ waiting: { kind: PromptKind.order, player: 0, count: 3, text: m('ask.put_back') } }, [intent]), names);
    expect(a.order).toEqual({ title: 'Put the cards back in any order', intent });
    expect(orderIntent(intent, [7, 5, 6]).objects).toEqual([7, 5, 6]);
  });

  it('offers the throw of a roll, named by the prompt (15.61)', () => {
    const intent = { player: 0, kind: IntentKind.throw };
    const a = actionsFor(update({ waiting: { kind: PromptKind.throw, player: 0, text: m('event.attack_roll') } }, [intent]), names);
    expect(a.throw).toEqual({ label: 'attack roll', intent });
    expect(a.buttons).toEqual([]);
  });
});

describe('aims', () => {
  const monster = { object: 40, player: -1 };
  const ann = { player: 0, is_player: true };

  it('gives a play its targets by its place in allowed', () => {
    const u = update({}, [
      { player: 0, kind: IntentKind.pass },
      { player: 0, kind: IntentKind.playLoot, objects: [7] },
      { player: 0, kind: IntentKind.playLoot, objects: [8] },
    ]);
    const a = actionsFor({ ...u, aims: [{ intent: 1, targets: [monster, ann] }] }, names);
    expect(a.cards.get(7)?.[0]?.targets).toEqual([monster, ann]);
    expect(a.cards.get(8)?.[0]?.targets).toBeUndefined();
  });

  it('keeps the reason an aim gives for wrong clicks', () => {
    const u = update({}, [{ player: 0, kind: IntentKind.playLoot, objects: [7] }]);
    const a = actionsFor({ ...u, aims: [{ intent: 0, targets: [monster], reason: m('refuse.pick.monster') }] }, names);
    expect(a.cards.get(7)?.[0]?.reason).toBe('Pick a monster.');
  });

  it('picks the dropped-on target from the target prompt', () => {
    const u = update({ waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.target, options: [card('gaper'), player(0), m('ask.cancel')] }, options: [monster, ann, { player: -1 }] }, [
      { player: 0, kind: IntentKind.choose, choice: 0 },
      { player: 0, kind: IntentKind.choose, choice: 1 },
      { player: 0, kind: IntentKind.choose, choice: 2 },
    ]);
    const { choice } = actionsFor(u, names);
    expect(aimedOption(choice, ann)?.choice).toBe(1);
    expect(aimedOption(choice, { object: 41, player: -1 })).toBeUndefined();
    expect(aimedOption({ title: '', purpose: Purpose.attackTarget, options: choice?.options ?? [] }, ann)).toBeUndefined();
  });

  it('tells players, stack items and cards apart', () => {
    expect(sameTarget(ann, { player: 0, is_player: true })).toBe(true);
    expect(sameTarget(ann, { object: 0, player: 0 })).toBe(false);
    expect(sameTarget({ stack_id: 2, player: 1 }, { stack_id: 2, player: 0 })).toBe(true);
    expect(sameTarget({ player: -1 }, { player: -1 })).toBe(false);
  });
});

// 15.29: what the player can't use now says why.
describe('blocked', () => {
  it('maps blocked cards and turn actions to their reasons', () => {
    const u = update({}, [{ player: 0, kind: IntentKind.pass }]);
    // Updates carry the turn actions; a card's reasons come when asked.
    const a = actionsFor(
      {
        ...u,
        blocked: [
          { kind: IntentKind.attack, object: 0, reason: m('refuse.no_attacks') },
          { kind: IntentKind.endTurn, object: 0, reason: m('refuse.must_attack') },
        ],
      },
      names,
      [
        { kind: IntentKind.playLoot, object: 7, reason: m('refuse.no_loot_plays') },
        { kind: IntentKind.activate, object: 9, reason: m('refuse.cost.used') },
        { kind: IntentKind.activate, object: 9, reason: m('refuse.cost.cents') },
      ],
    );
    expect(a.turn.why).toEqual({ attack: 'No attacks left', endTurn: 'You must attack first' });
    expect(a.blocked.get(7)).toBe('No loot plays left');
    expect(a.blocked.get(9)).toBe('Used; it recharges on your turn');
    expect(a.blocked.has(0)).toBe(false);
  });

  it('is empty when the server sends no reasons', () => {
    const a = actionsFor(update({}, []), names);
    expect(a.blocked.size).toBe(0);
    expect(a.turn.why).toBeUndefined();
  });
});

// Curse of Fatigue: "You can't recharge more than 1 item during your
// recharge step." Its question comes with no words, only its purpose.
describe('choiceTitle', () => {
  it('asks which item to recharge (R-TURN-02, FR-77)', () => {
    expect(choiceTitle({ kind: PromptKind.choose, player: 0, purpose: 13 }, plainNames)).toBe('Choose an item to recharge');
  });
});

// 19.17: each order of replacement effects says what it gives.
describe('outcomeLines', () => {
  const names = new Map([
    ['bum_bo', 'Bum-Bo!'],
    ['counterfeit_penny', 'Counterfeit Penny'],
    ['poker_chip', 'Poker Chip'],
  ]);
  const name = (ref: string) => names.get(ref) ?? ref;
  const you = 0;
  const lines = (o: OutcomeView) => outcomeLines(o, { card: name, player: (p) => ['Ann', 'Bo', 'Cy'].at(p) ?? '?' }, you);

  it('names the card that levels up and the one that does nothing', () => {
    const o = { actions: [{ kind: ActionKind.addCounters, player: 0, amount: 3, card: 'bum_bo' }], unused: ['counterfeit_penny'] };
    expect(lines(o)).toEqual(['Bum-Bo! levels up by 3', 'Counterfeit Penny does nothing']);
  });

  it('says a gain, a roll, a prevention and a second pick', () => {
    expect(lines({ actions: [{ kind: ActionKind.gainCents, player: 0, amount: 4 }] })).toEqual(['You gain 4¢']);
    expect(lines({ actions: [{ kind: ActionKind.pushLingering, player: 0, amount: 4, card: 'poker_chip' }] })).toEqual([
      'Poker Chip rolls for 4¢',
    ]);
    expect(lines({})).toEqual(['Nothing happens']);
    expect(lines({ damage: 0 })).toEqual(['You take 0 damage']); // 19.286
    expect(lines({ damage: 1, unused: ['counterfeit_penny'] })).toEqual(['You take 1 damage', 'Counterfeit Penny does nothing']);
    expect(lines({ again: true })).toEqual(['Then you pick the next card']);
  });

  // R-ABIL-33 asks for the order of two replacements. Both cards may be
  // two, one a Modeling Clay copy. Damocles: "gain that many +1";
  // Lucky Toe: "loot that much +1". So 1 treasure is 3, and 3 loot 5.
  it('says the treasure and the loot gained (37.9)', () => {
    expect(lines({ actions: [{ kind: ActionKind.gainTreasure, player: 0, amount: 3 }] })).toEqual(['You gain 3 treasures']);
    expect(lines({ actions: [{ kind: ActionKind.gainTreasure, player: 0, amount: 1 }] })).toEqual(['You gain 1 treasure']);
    expect(lines({ actions: [{ kind: ActionKind.loot, player: 0, amount: 5 }] })).toEqual(['You loot 5']);
  });

  // A dead monster becomes a soul (R-DEATH-08) or goes to its discard
  // (R-ZONE-06). No two cards rewrite that today.
  it('says a soul and a discard (37.9)', () => {
    expect(lines({ actions: [{ kind: ActionKind.becomeSoul, player: 0, amount: 0, card: 'poker_chip' }] })).toEqual(['You gain the soul of Poker Chip']);
    expect(lines({ actions: [{ kind: ActionKind.discardObject, player: -1, amount: 0, card: 'poker_chip' }] })).toEqual(['Poker Chip goes to discard']);
  });

  // Equality: "instead each player gains that much ¢." Counterfeit Penny
  // is Ann's. The engine's test (outcome_view_test.go) has the numbers.
  it('names who gains, when it is another player (37.26)', () => {
    const cents = (player: number, amount: number) => ({ kind: ActionKind.gainCents, player, amount });
    expect(lines({ actions: [cents(0, 11), cents(1, 10)] })).toEqual(['You gain 11¢', 'Bo gains 10¢']);
    const other = (kind: number, amount: number, card?: string) => lines({ actions: [{ kind, player: 1, amount, ...(card ? { card } : {}) }] });
    expect(other(ActionKind.gainTreasure, 1)).toEqual(['Bo gains 1 treasure']);
    expect(other(ActionKind.gainTreasure, 3)).toEqual(['Bo gains 3 treasures']);
    expect(other(ActionKind.loot, 2)).toEqual(['Bo loots 2']);
    expect(other(ActionKind.becomeSoul, 0, 'poker_chip')).toEqual(['Bo gains the soul of Poker Chip']);
    // R-ABIL-33: the affected player orders their own cards.
    expect(lines({ again: true, again_by: 1 })).toEqual(['Then Bo picks the next card']);
  });

  // "You may instead forego the reward and put counters on the present"
  // (R-KRAMPUS-07); Lucky Toe: "instead loot that much +1". The Leech's 1
  // loot: 2 when Ann declines, in either order; the counters differ.
  it('says both answers of an optional replacement (37.26)', () => {
    const take = (n: number) => ({ key: 'card.how_the_krampus_stole_christmas.put_loot', args: { n } });
    const declined = { actions: [{ kind: ActionKind.loot, player: 0, amount: 2 }] };
    expect(lines({ unused: ['lucky_toe'], offers: [{ player: 0, take: take(1) }], declined })).toEqual(['You loot 2', 'Or: Put 1 counter on the loot present']);
    expect(lines({ offers: [{ player: 0, take: take(2) }], declined })).toEqual(['You loot 2', 'Or: Put 2 counters on the loot present']);
    expect(lines({ offers: [{ player: 1, take: take(2) }], declined })).toEqual(['You loot 2', 'Or Bo: Put 2 counters on the loot present']);
  });

  it('passes the outcome on to the choice option', () => {
    const outcome = { actions: [{ kind: ActionKind.gainCents, player: 0, amount: 4 }] };
    const u = update({ waiting: { kind: PromptKind.choose, player: 0, options: [card('counterfeit_penny')] }, options: [{ object: 7, player: -1, outcome }] }, [
      { player: 0, kind: IntentKind.choose, choice: 0 },
    ]);
    expect(actionsFor(u, { card: name, player: String }).choice?.options[0]?.outcome).toEqual(outcome);
  });
});

// 19.19: a trigger option is its card with the ability's words.
describe('trigger order', () => {
  const choice = (options: Msg[]) =>
    actionsFor(
      update({ waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.triggerOrder, options } }, [
        { player: 0, kind: IntentKind.choose, choice: 0 },
      ]),
      names,
    ).choice;

  it('says the first one resolves last', () => {
    expect(choice([card('cains_eye')])?.title).toMatch(/resolves last/);
  });

  it('splits the option into the card and its ability text', () => {
    const ability = m('ask.ability', { card: { card: 'cains_eye' }, text: 'At the start of your turn, look.' });
    expect(choice([ability])?.options[0]).toMatchObject({
      card: 'cains_eye',
      line: 'At the start of your turn, look.',
    });
  });

  it('keeps an option that names no card as text', () => {
    const o = choice([m('ask.words', { text: 'unknown: text' })])?.options[0];
    expect(o?.card).toBeUndefined();
    expect(o?.line).toBeUndefined();
  });
});

describe('modeLines', () => {
  // Dagaz with no curse in play: the engine offers the second mode only,
  // then "cancel"; the view lists both modes.
  const pick = (choice: number) => ({ player: 0, kind: IntentKind.choose, choice });
  const choice = actionsFor(
    update({ waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.mode, options: [m('ask.words', { text: 'Protect a player.' }), m('ask.cancel')] } }, [pick(0), pick(1)]),
    names,
  ).choice;
  const modes = [
    { text: 'Destroy a curse.', option: -1 },
    { text: 'Protect a player.', option: 0 },
  ];

  it('lists every mode in card order; one with no target has no intent', () => {
    if (!choice) {
      throw new Error('no choice');
    }
    const { lines } = modeLines(choice, modes);
    expect(lines).toEqual([{ text: 'Destroy a curse.' }, { text: 'Protect a player.', intent: pick(0) }]);
  });

  it('finds the cancel option: the one that is no mode', () => {
    if (!choice) {
      throw new Error('no choice');
    }
    expect(modeLines(choice, modes).cancel).toEqual(pick(1));
  });
});

describe('endTurnLook (20.10)', () => {
  const turn = (allowed: Update['allowed']) => actionsFor(update({}, allowed), names).turn;
  const end = { player: 0, kind: IntentKind.endTurn };
  const pass = { player: 0, kind: IntentKind.pass };

  it('is waiting on another player\'s turn, whatever is allowed', () => {
    expect(endTurnLook(turn([end, pass]), false, true)).toBe('waiting');
    expect(endTurnLook(turn([]), false, false)).toBe('waiting');
  });

  it('is turn on the own turn while plays are left', () => {
    expect(endTurnLook(turn([end, pass, { player: 0, kind: IntentKind.attack }]), true, true)).toBe('turn');
    expect(endTurnLook(turn([end, { player: 0, kind: IntentKind.playLoot, objects: [7] }]), true, true)).toBe('turn');
    expect(endTurnLook(turn([end, { player: 0, kind: IntentKind.activate, objects: [3] }]), true, true)).toBe('turn');
  });

  it('is turn while ending is not allowed yet', () => {
    expect(endTurnLook(turn([pass]), true, true)).toBe('turn');
    expect(endTurnLook(turn([]), true, true)).toBe('turn');
  });

  it('is done once only passing and ending are left', () => {
    expect(endTurnLook(turn([end, pass]), true, true)).toBe('done');
    expect(endTurnLook(turn([end]), true, true)).toBe('done');
  });

  it('is turn, not done, while the viewer may not act', () => {
    expect(endTurnLook(turn([end, pass]), true, false)).toBe('turn');
  });
});

describe('shownByChoice', () => {
  it('lists the card options and the subject of the own choose prompt (19.130)', () => {
    const u = update(
      {
        waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.answer, options: [card('a_dime'), card('bomb'), m('ask.yes')] },
        subject: { id: 9, card: 'a_penny', charged: false },
      },
      [],
    );
    expect([...shownByChoice(u, 0)].sort()).toEqual(['a_dime', 'a_penny', 'bomb']);
    // Another player's prompt, or no prompt, showed this viewer nothing.
    expect(shownByChoice(u, 1).size).toBe(0);
    expect(shownByChoice(update({}, []), 0).size).toBe(0);
    expect(shownByChoice(null, 0).size).toBe(0);
  });
});

describe('shownByChoices', () => {
  // Friendly Sack: "Look at the top 3 cards of the loot deck. Put one in
  // your hand": the look and the choice about the same cards come in one
  // update, so the choice already shows them (19.306).
  it('adds the cards of the choice that comes with the look (19.306)', () => {
    const last = update({}, []);
    const u = update({ waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.answer, options: [card('a_dime'), card('bomb'), card('pills')] } }, []);
    expect([...shownByChoices(last, u, 0)].sort()).toEqual(['a_dime', 'bomb', 'pills']);
    // Another player's choice shows this viewer nothing.
    expect(shownByChoices(last, u, 1).size).toBe(0);
  });

  it('keeps the cards the last choice showed (19.130)', () => {
    const last = update({ waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.answer, options: [card('a_dime')] } }, []);
    expect([...shownByChoices(last, update({}, []), 0)]).toEqual(['a_dime']);
  });
});


// 20.26: a deck or discard pile option shows the pile, not a button.
describe('pile options', () => {
  const choice = (options: Msg[], discards: Update['view']['discards'] = [null, null, null, null]) =>
    actionsFor(
      update(
        { discards, waiting: { kind: PromptKind.choose, player: 0, options } },
        options.map((_, i) => ({ player: 0, kind: IntentKind.choose, choice: i })),
      ),
      names,
    ).choice;

  // The keys are the engine's DeckOption and DiscardOption (msg.go).
  it('reads the deck an option is', () => {
    const o = choice([m('ask.deck.treasure'), m('ask.deck.loot'), m('ask.deck.monster'), m('ask.deck.room')])?.options;
    expect(o?.map((x) => x.pile)).toEqual([
      { kind: 'treasure', discard: false },
      { kind: 'loot', discard: false },
      { kind: 'monster', discard: false },
      { kind: 'room', discard: false },
    ]);
  });

  // The Curse's ↷: "Put the top card of any discard on top of its deck."
  it('gives a discard pile option its top card', () => {
    const o = choice([m('ask.discard.loot'), m('ask.discard.monster')], [null, { id: 9, card: 'a_penny', charged: true }, null, null])?.options;
    expect(o?.[0]?.pile).toEqual({ kind: 'loot', discard: true, top: 'a_penny' });
    expect(o?.[1]?.pile).toEqual({ kind: 'monster', discard: true });
  });

  it('keeps other options as they are', () => {
    const o = choice([m('ask.no'), card('the_d6'), m('ask.deck.unknown')])?.options;
    expect(o?.map((x) => x.pile)).toEqual([undefined, undefined, undefined]);
  });
});

// 18.27: a dice value option shows a die, not a button.
describe('dice options', () => {
  const choice = (options: Msg[]) =>
    actionsFor(
      update(
        { waiting: { kind: PromptKind.choose, player: 0, options } },
        options.map((_, i) => ({ player: 0, kind: IntentKind.choose, choice: i })),
      ),
      names,
    ).choice;

  // God Head: "change the result of a dice roll to a 1 or 6". The key is
  // the engine's DiceOption (msg.go).
  it('reads the dice value an option is', () => {
    const o = choice([m('ask.dice', { n: 1 }), m('ask.dice', { n: 6 })])?.options;
    expect(o?.map((x) => x.dice)).toEqual([1, 6]);
    expect(o?.map((x) => x.label)).toEqual(['1', '6']);
  });

  // An amount (Jar of Flies: remove 1, 2 or 3 counters) is no dice value;
  // it stays a button.
  it('keeps an amount a button', () => {
    const o = choice([m('ask.number', { n: 2 }), m('ask.no')])?.options;
    expect(o?.map((x) => x.dice)).toEqual([undefined, undefined]);
  });
});

describe('giveIntent', () => {
  it('sends from 1 to all the giver has (R-BARTER-05)', () => {
    const offer = { player: 0, kind: IntentKind.give, choice: 2, amount: 6 };
    expect(giveIntent(offer, 4)).toEqual({ ...offer, amount: 4 });
    expect(giveIntent(offer, 0)).toEqual({ ...offer, amount: 1 });
    expect(giveIntent(offer, 9)).toEqual({ ...offer, amount: 6 });
  });
});
