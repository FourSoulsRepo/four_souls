import { describe, expect, it } from 'vitest';
import { IntentKind, PromptKind, Purpose, type Actions, type ChoiceOption } from './actions';
import type { GameView, Intent, StackItem } from './protocol';
import { activity, askedSeat, fighters, forcedAttack, mustAttackLine, mustAttackTip, mustTargets, myMove, picking, promptBanner, stackPrompt, tablePick } from './prompt';
import { StackKind } from './stack';

const view: GameView = {
  players: [
    { id: 0, character: { id: 1, card: 'isaac', charged: true }, hp: 2, atk: 1, cents: 3, souls: 0, in_play: null, hand_size: 3, loot_plays: 0, attacks: 0, purchases: 0 },
    { id: 1, character: { id: 2, card: 'cain', charged: true }, hp: 2, atk: 1, cents: 3, souls: 0, in_play: null, hand_size: 3, loot_plays: 0, attacks: 0, purchases: 0 },
  ],
  shop: null,
  monsters: [{ top: { id: 9, card: 'gaper', charged: true } }],
  deck_sizes: [1, 1, 1, 0],
  discards: [null, null, null, null],
  discard_sizes: [0, 0, 0, 0],
  stack: null,
  turn: { active: 0, number: 3, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
  waiting: { kind: PromptKind.priority, player: 0 },
};

const names = {
  player: (p: number) => ['Ann', 'Bo'].at(p) ?? '?',
  card: (ref: string) => ref.toUpperCase(),
};

const none: Actions = { buttons: [], turn: {}, cards: new Map(), blocked: new Map(), choice: null, discard: null, order: null, throw: null, give: [] };
const intent = (kind: number): Intent => ({ player: 0, kind });

const loot: StackItem = {
  id: 1,
  kind: StackKind.loot,
  controller: 1,
  source: 5,
  card: 'a_penny',
  target: { player: 0 },
  ability: { card: '', index: 0 },
  roll_for: { card: '', index: 0 },
};

const banner = (v: GameView, you: number, actions = none) => promptBanner(v, you, names, actions);

describe('promptBanner', () => {
  it('says what the player may do on their own turn', () => {
    const all = { ...none, cards: new Map([[7, []]]), turn: { attack: intent(IntentKind.attack), buy: intent(IntentKind.purchase), endTurn: intent(IntentKind.endTurn) } };
    expect(banner(view, 0, all)).toEqual({ kind: 'turn', mine: true, player: 0, title: 'Your turn', hint: 'Play a card, attack, buy, or end the turn' });
    const attack = { ...none, turn: { attack: intent(IntentKind.attack) } };
    expect(banner(view, 0, attack)?.hint).toBe('Attack');
    const idle = { ...none, turn: { endTurn: intent(IntentKind.endTurn), idle: true } };
    expect(banner(view, 0, idle)?.hint).toBe('Nothing left to do: end the turn');
    expect(banner(view, 0)?.hint).toBe('Pass to go on');
  });

  it('names whom the game waits for, and what for', () => {
    expect(banner(view, 1)).toEqual({ kind: 'turn', mine: false, player: 0, title: 'Waiting for Ann', hint: 'Playing their turn' });
    const out = { ...view, waiting: { kind: PromptKind.priority, player: 1 } };
    expect(banner(out, 1)).toMatchObject({ kind: 'act', title: 'You may act', hint: 'Use an item or a loot card, or pass' });
    expect(banner(out, 0)).toMatchObject({ kind: 'act', title: 'Waiting for Bo', hint: 'May act, or pass' });
  });

  it('asks to respond to the top of the stack', () => {
    const stacked = { ...view, stack: [loot] };
    expect(banner(stacked, 0)).toMatchObject({ kind: 'respond', mine: true, title: 'Respond, or pass', hint: 'On the stack: Bo plays A_PENNY' });
    expect(banner(stacked, 1)).toMatchObject({ kind: 'respond', mine: false, title: 'Waiting for Ann', hint: 'Respond, or pass' });
  });

  it('covers choices, discards, orders and throws', () => {
    const at = (waiting: GameView['waiting']) => ({ ...view, waiting });
    expect(banner(at({ kind: PromptKind.choose, player: 0, purpose: 6 }), 0)).toMatchObject({ kind: 'choose', title: 'Choose a target' });
    expect(banner(at({ kind: PromptKind.choose, player: 0, text: { key: 'card.the_mirror.pay_hp_down_to_1' } }), 1)).toMatchObject({ title: 'Waiting for Ann', hint: 'Pay HP down to 1?' });
    expect(banner(at({ kind: PromptKind.discard, player: 0, count: 1 }), 0)).toMatchObject({ kind: 'discard', title: 'Discard 1 loot card' });
    expect(banner(at({ kind: PromptKind.discard, player: 0, count: 2 }), 1)?.hint).toBe('Discard 2 loot cards');
    expect(banner(at({ kind: PromptKind.order, player: 0, purpose: 12 }), 0)).toMatchObject({ kind: 'order', title: 'Choose the card for the very bottom' });
    const throwing = at({ kind: PromptKind.throw, player: 0, text: { key: 'event.attack_roll' } });
    expect(banner(throwing, 0)).toMatchObject({ kind: 'throw', title: 'Throw the dice', hint: 'For the attack roll' });
    expect(banner(throwing, 1)?.hint).toBe('Throw the dice for the attack roll');
  });

  it('tells an offer of ¢ from each side (ADR 041, item 7.5)', () => {
    const gift = { ...view, waiting: { kind: PromptKind.choose, player: 1, purpose: Purpose.gift, text: { key: 'prompt.gift', args: { player: { player: 0 }, n: 3 } } } };
    expect(banner(gift, 1)).toMatchObject({ kind: 'choose', mine: true, title: 'Ann offers you 3¢. Accept?' });
    expect(banner(gift, 0)).toMatchObject({ mine: false, title: 'Waiting for Bo', hint: 'Answering your offer of 3¢' });
    expect(banner(gift, 2)).toMatchObject({ mine: false, title: 'Waiting for Bo', hint: "Answering Ann's offer of 3¢" });
    expect(stackPrompt(banner(gift, 0), names)).toBe('Bo: Answering your offer of 3¢');
  });

  it("says the player's own aim, and how to cancel it", () => {
    const aiming = { source: 9, targets: [] };
    expect(promptBanner(view, 0, names, none, aiming)).toMatchObject({ kind: 'aim', mine: true, title: 'Choose a target', hint: 'For GAPER. Esc cancels' });
  });

  it('shows nothing once the game is over', () => {
    expect(banner({ ...view, over: true }, 0)).toBeNull();
  });
});

describe('stackPrompt', () => {
  it('repeats prompts other than priority in the stack panel (V-11)', () => {
    const choosing = { ...view, waiting: { kind: PromptKind.choose, player: 1, purpose: 6 } };
    expect(stackPrompt(banner(choosing, 0), names)).toBe('Bo: Choose a target');
    expect(stackPrompt(banner(choosing, 1), names)).toBe('Choose a target');
    expect(stackPrompt(banner(view, 0), names)).toBeUndefined();
    expect(stackPrompt(null, names)).toBeUndefined();
  });
});

describe('picking', () => {
  it('is on while aiming or while a choice offers a table target', () => {
    expect(picking(none, null)).toBe(false);
    expect(picking(none, { source: 1, targets: [] })).toBe(true);
    const option = { label: 'gaper', intent: intent(IntentKind.choose) };
    const dialog = { ...none, choice: { title: 'Choose one', purpose: 8, options: [option] } };
    expect(picking(dialog, null)).toBe(false);
    const table = { ...none, choice: { title: 'Choose a target', purpose: 6, options: [{ ...option, target: { object: 9, player: 0 } }] } };
    expect(picking(table, null)).toBe(true);
  });
});

describe('tablePick', () => {
  const option = { label: 'gaper', intent: intent(IntentKind.choose) };
  const gaper = { ...option, target: { object: 9, player: -1 } };
  const deck = { ...option, label: 'deck', target: { object: 0, player: -1, deck: true } };
  const choice = (purpose: number, options: ChoiceOption[] = [gaper, deck]) => ({ title: 'Choose', purpose, options });

  it('picks what to attack, what to buy and a slot on the table (18.11)', () => {
    expect(tablePick(choice(Purpose.attackTarget))).toBe(true);
    expect(tablePick(choice(Purpose.purchase))).toBe(true);
    expect(tablePick(choice(Purpose.monsterSlot, [gaper]))).toBe(true);
  });

  it('keeps the dialog for other choices and for an option off the table', () => {
    expect(tablePick(null)).toBe(false);
    expect(tablePick(choice(Purpose.target))).toBe(false);
    expect(tablePick(choice(Purpose.penaltyItem))).toBe(false);
    expect(tablePick(choice(Purpose.monsterSlot, [gaper, option]))).toBe(false);
    expect(tablePick(choice(Purpose.attackTarget, []))).toBe(false);
  });

  it('says to click on the table in the banner', () => {
    const asked = { ...view, waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.attackTarget } };
    const actions = { ...none, choice: choice(Purpose.attackTarget) };
    expect(banner(asked, 0, actions)).toMatchObject({ kind: 'choose', title: 'Choose what to attack', hint: 'Click a glowing card' });
    expect(banner(asked, 1)).toMatchObject({ title: 'Waiting for Ann', hint: 'Choose what to attack' });
  });
});

describe('myMove', () => {
  it('glows for the asked player, on any seat, but not while they pick (15.95)', () => {
    expect(myMove(banner(view, 0), false)).toBe(true);
    expect(myMove(banner(view, 1), false)).toBe(false);
    const out = { ...view, waiting: { kind: PromptKind.priority, player: 1 } };
    expect(myMove(banner(out, 1), false)).toBe(true);
    expect(myMove(banner(view, 0), true)).toBe(false);
    expect(myMove(promptBanner(view, 0, names, none, { source: 9, targets: [] }), false)).toBe(false);
    expect(myMove(null, false)).toBe(false);
  });
});

describe('askedSeat', () => {
  it('is the player the game waits for, or nobody (15.95)', () => {
    expect(askedSeat(view)).toBe(0);
    expect(askedSeat({ ...view, waiting: { kind: PromptKind.throw, player: 1 } })).toBe(1);
    expect(askedSeat({ ...view, waiting: { kind: PromptKind.none, player: 0 } })).toBe(-1);
    expect(askedSeat({ ...view, over: true })).toBe(-1);
  });
});

describe('activity', () => {
  const said = (v: GameView) =>
    activity(v, names)
      ?.map((p) => p.text)
      .join('') ?? null;
  const top = (it: Partial<StackItem>): GameView => ({ ...view, waiting: { kind: PromptKind.priority, player: 1 }, stack: [{ ...loot, ...it }] });

  it('says nothing before turn 1, while the first player is rolled for (15.43)', () => {
    const rolling = { ...view, waiting: { kind: PromptKind.throw, player: 0, text: { key: 'event.first_player_roll' } }, first_roll: { round: 1, players: [0, 1] } };
    expect(said(rolling)).toBeNull();
  });

  it('says the active player is thinking while the game waits for them', () => {
    expect(said(view)).toBe('Ann is thinking');
    const choice = { ...view, waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.target } };
    expect(said(choice)).toBe('Ann is thinking');
  });

  it('says nothing while others answer, or once the game is over', () => {
    expect(said({ ...view, waiting: { kind: PromptKind.priority, player: 1 } })).toBeNull();
    expect(said({ ...view, over: true })).toBeNull();
  });

  it('names the card the active player plays or uses', () => {
    expect(said(top({ controller: 0 }))).toBe('Ann plays A_PENNY');
    expect(said(top({ controller: 0, kind: StackKind.ability, card: 'the_d6' }))).toBe('Ann uses THE_D6');
    // A response of another player is not the active player's doing.
    expect(said(top({ controller: 1 }))).toBeNull();
  });

  it('names what the active player attacks', () => {
    expect(said({ ...view, attack: {} })).toBe('Ann declares an attack');
    expect(said({ ...view, attack: { deck: true } })).toBe('Ann attacks the monster deck');
    expect(said({ ...view, attack: { target: 9 } })).toBe('Ann attacks GAPER');
    const parts = activity({ ...view, attack: { target: 2 } }, names);
    expect(parts?.at(-1)).toEqual({ text: 'Bo', role: 'target', player: 1 });
    // The attack stays the activity while another player responds.
    expect(said({ ...top({ controller: 1 }), attack: { target: 9 } })).toBe('Ann attacks GAPER');
  });

  it('says the active player buys or pays the death penalty', () => {
    expect(said({ ...view, buying: true })).toBe('Ann is buying');
    expect(said(top({ controller: -1, kind: StackKind.penalty, target: { player: 0, is_player: true } }))).toBe('Ann pays the death penalty');
    const lose = { ...view, waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.penaltyItem } };
    expect(said(lose)).toBe('Ann pays the death penalty');
  });
});

describe('fighters', () => {
  it('frames the attacker and its target once it is chosen (15.31)', () => {
    expect(fighters(view)).toEqual([]);
    expect(fighters({ ...view, attack: { deck: true } })).toEqual([]);
    expect(fighters({ ...view, attack: { target: 9 } })).toEqual([1, 9]);
    // A player attacked by another: both characters.
    expect(fighters({ ...view, attack: { target: 2 } })).toEqual([1, 2]);
    expect(fighters({ ...view, attack: { target: 9 }, over: true })).toEqual([]);
  });
});

describe('forced attacks', () => {
  const must = (turn: Partial<GameView['turn']>): GameView => ({ ...view, turn: { ...view.turn, ...turn } });

  // The engine says what is owed; the turn's fields are not read then
  // (37.26). R-KRAMPUS-11: "can't be attacked" below 5 souls, so the
  // guarded boss Monster Manual names is not owed ("if able").
  it('draws the owed attack the server sends, not the turn (FR-78)', () => {
    const guarded = must({ manual_attack: 9 });
    expect(mustTargets(guarded)).toEqual([9]); // an old record: as it was
    expect(forcedAttack({ ...guarded, owed: {} })).toBeNull();
    expect(mustAttackLine({ ...guarded, owed: {} }, names)).toBeUndefined();
    const free = { ...guarded, owed: { targets: [9] } };
    expect(forcedAttack(free)).toEqual({ targets: [9], deck: false, left: 0, random: false });
    expect(mustAttackTip(free, 0, names)).toBe('You must attack: GAPER');
    expect(mustAttackLine({ ...view, owed: { deck: true, left: 2 } }, names)).toBe('You must attack: the monster deck (2 left)');
    expect(forcedAttack({ ...view, owed: { random: true } })?.random).toBe(true);
    expect(forcedAttack({ ...free, over: true })).toBeNull();
  });

  it('marks the monster the player must attack and names it in the banner (19.180, 19.181)', () => {
    const v = must({ must_attack: 9, must_attacks: 2 });
    expect(forcedAttack(v)).toEqual({ targets: [9], deck: false, left: 2, random: false });
    expect(mustTargets(v)).toEqual([9]);
    expect(mustAttackLine(v, names)).toBe('You must attack: GAPER (2 left)');
    expect(banner(v, 0)?.hint).toBe('You must attack: GAPER (2 left)');
    // Monster Manual owes no count, only the monster.
    expect(mustAttackLine(must({ must_attack: 9 }), names)).toBe('You must attack: GAPER');
    // Lust for Blood named a player's character, with a count, before
    // 19.241: such records still say it this way.
    expect(mustAttackLine(must({ must_attack: 2, must_attacks: 1 }), names)).toBe('You must attack: Bo (1 left)');
    expect(mustTargets(must({ must_attack: 2 }))).toEqual([2]);
  });

  it('says only the count when no target is named (19.181)', () => {
    const v = must({ must_attacks: 1 });
    expect(mustTargets(v)).toEqual([]);
    expect(mustAttackLine(v, names)).toBe('You must attack (1 left)');
  });

  it('names the monster deck first, as the engine asks for it first (19.182)', () => {
    const v = must({ must_attack: 9, must_attacks: 2, must_attack_deck: 1 });
    expect(forcedAttack(v)?.deck).toBe(true);
    expect(mustAttackLine(v, names)).toBe('You must attack: the monster deck (2 left)');
  });

  it('drops a monster that left the table, and says nothing while an attack is open', () => {
    expect(forcedAttack(must({ must_attack: 99 }))).toBeNull();
    expect(mustTargets(must({ must_attack: 99, must_attacks: 1 }))).toEqual([]);
    expect(mustAttackLine({ ...must({ must_attack: 9, must_attacks: 1 }), attack: {} }, names)).toBeUndefined();
    expect(mustTargets({ ...must({ must_attack: 9 }), over: true })).toEqual([]);
    expect(forcedAttack(view)).toBeNull();
  });

  // Boss Rush!: "Put them in one or more monster slots not being
  // attacked ... The active player must make an additional attack on
  // one of them this turn." (19.241)
  it('names each boss Boss Rush! owes an attack on, and only those on top (19.241)', () => {
    const bosses: GameView = {
      ...view,
      monsters: [{ top: { id: 9, card: 'gaper', charged: true } }, { top: { id: 11, card: 'monstro', charged: true } }, { top: { id: 12, card: 'widow', charged: true } }],
    };
    const owe = (turn: Partial<GameView['turn']>): GameView => ({ ...bosses, turn: { ...bosses.turn, ...turn } });
    // Two slots: either boss, both framed red.
    const two = owe({ must_attack_one_of: [11, 12] });
    expect(forcedAttack(two)).toEqual({ targets: [11, 12], deck: false, left: 0, random: false });
    expect(mustTargets(two)).toEqual([11, 12]);
    expect(mustAttackTip(two, 0, names)).toBe('You must attack: MONSTRO or WIDOW');
    // One slot: Widow covers Monstro (R-ZONE-10), so only Widow.
    const one: GameView = {
      ...bosses,
      monsters: [{ top: { id: 9, card: 'gaper', charged: true } }, { top: { id: 12, card: 'widow', charged: true }, covered: [{ id: 11, card: 'monstro', charged: true }] }],
      turn: { ...bosses.turn, must_attack_one_of: [11, 12] },
    };
    expect(mustTargets(one)).toEqual([12]);
    expect(mustAttackTip(one, 0, names)).toBe('You must attack: WIDOW');
    // A boss killed first: the other one is left.
    expect(mustAttackTip(owe({ must_attack_one_of: [99, 12] }), 0, names)).toBe('You must attack: WIDOW');
    // No boss left: the owed attack ends; no line, no red button.
    expect(forcedAttack(owe({ must_attack_one_of: [98, 99] }))).toBeNull();
    expect(mustAttackTip(owe({ must_attack_one_of: [98, 99] }), 0, names)).toBeUndefined();
    // With Monster Manual on the Gaper too, all three; the attacker picks (R-ATK-03).
    expect(mustAttackTip(owe({ must_attack: 9, must_attack_one_of: [11, 12] }), 0, names)).toBe('You must attack: GAPER or MONSTRO or WIDOW');
  });

  // Newer servers name the bosses' cards (must_attack_one_of_cards):
  // "on one of them" still holds for a boss that comes up from under a
  // dead one as a new object (R-ZONE-01; owner, 2026-11-24; 19.241).
  it('finds the bosses by card, also one that came up uncovered (19.241)', () => {
    const owe = (monsters: GameView['monsters']): GameView => ({ ...view, monsters, turn: { ...view.turn, must_attack_one_of_cards: ['monstro', 'widow'] } });
    // Two slots: either boss.
    const two = owe([{ top: { id: 9, card: 'gaper', charged: true } }, { top: { id: 11, card: 'monstro', charged: true } }, { top: { id: 12, card: 'widow', charged: true } }]);
    expect(mustTargets(two)).toEqual([11, 12]);
    expect(mustAttackTip(two, 0, names)).toBe('You must attack: MONSTRO or WIDOW');
    // One slot: Widow covers Monstro (R-ZONE-10), so only Widow.
    const one = owe([{ top: { id: 9, card: 'gaper', charged: true } }, { top: { id: 12, card: 'widow', charged: true }, covered: [{ id: 11, card: 'monstro', charged: true }] }]);
    expect(mustTargets(one)).toEqual([12]);
    // A Bomb kills Widow; Monstro comes up as object 13: still owed.
    const up = owe([{ top: { id: 9, card: 'gaper', charged: true } }, { top: { id: 13, card: 'monstro', charged: true } }]);
    expect(mustTargets(up)).toEqual([13]);
    expect(mustAttackTip(up, 0, names)).toBe('You must attack: MONSTRO');
    // Both gone from the table: the duty ends.
    expect(forcedAttack(owe([{ top: { id: 9, card: 'gaper', charged: true } }]))).toBeNull();
    // Lust for Blood! names a character's card: "an additional attack
    // against them".
    expect(mustTargets({ ...view, turn: { ...view.turn, must_attack_one_of_cards: ['cain'] } })).toEqual([2]);
  });

  // Several duties of a kind stay owed; the attacker picks the order
  // (S-OFF Attacking, S-DCR #119; Q-82, 19.298).
  it('names every owed duty, not only the last (19.298)', () => {
    const table: GameView = {
      ...view,
      monsters: [{ top: { id: 9, card: 'gaper', charged: true } }, { top: { id: 11, card: 'monstro', charged: true } }, { top: { id: 12, card: 'widow', charged: true } }],
    };
    const owe = (turn: Partial<GameView['turn']>): GameView => ({ ...table, turn: { ...table.turn, ...turn } });
    // Krampus and The Harbingers: both "must attack this".
    expect(mustTargets(owe({ must_attack: 9, must_attack_more: [11] }))).toEqual([9, 11]);
    // Friendly Ball on Widow, then Lust for Blood! on a player.
    expect(mustTargets(owe({ must_attack_one_of_cards: ['widow'], must_attack_more_of: [['cain']] }))).toEqual([12, 2]);
    // Monster Manual twice: both, before any other duty (Q-76).
    expect(mustTargets(owe({ manual_attack: 12, manual_more: [9], must_attack: 11 }))).toEqual([12, 9]);
  });

  it('shows the line to the active player only; others see their turn', () => {
    expect(banner(must({ must_attacks: 1 }), 1)?.hint).toBe('Playing their turn');
  });

  // The attack button's tooltip (18.35, ADR 037 item 7): it names what
  // the card makes the player attack, on their own turn only.
  it('names the target on the attack button, by target kind (18.35)', () => {
    const tip = (v: GameView, you = 0) => mustAttackTip(v, you, names);
    // Monster Manual: "Choose a monster. The active player must attack
    // that monster this turn if able."
    expect(tip(must({ must_attack: 9 }))).toBe('You must attack: GAPER');
    // Lust for Blood!: "Choose a player. You must make an additional
    // attack against them." One attack, on them (19.241).
    expect(tip(must({ must_attack_one_of: [2] }))).toBe('You must attack: Bo');
    // Ambush!: "The active player must attack the monster deck 2 times
    // this turn."
    expect(tip(must({ must_attacks: 2, must_attack_deck: 2 }))).toBe('You must attack: the monster deck (2 left)');
    // Envy: "the active player must make an additional attack": any target.
    expect(tip(must({ must_attacks: 1 }))).toBe('You must attack (1 left)');
    // Pilfering Krampus: "players must attack a random minion once each
    // turn if able".
    const krampus = { ...view, random_attack: true };
    expect(forcedAttack(krampus)).toEqual({ targets: [], deck: false, left: 0, random: true });
    expect(mustTargets(krampus)).toEqual([]);
    expect(tip(krampus)).toBe('You must attack: a random minion');
    // Another player's turn: their duty, not the viewer's.
    expect(tip(must({ must_attack: 9 }), 1)).toBeUndefined();
    // Nothing owed, or the owed attack is being made: no red button.
    expect(tip(view)).toBeUndefined();
    expect(tip({ ...must({ must_attack: 9 }), attack: { target: 9 } })).toBeUndefined();
  });
});
