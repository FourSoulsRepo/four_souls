// The prompt banner (15.28, V-20): what the game waits for, in a few
// words. Pure, so every prompt is tested without a browser.
import { choiceTitle, PromptKind, Purpose, type Actions } from './actions';
import { language, say, t } from './i18n';
import type { GameView } from './protocol';
import { monsterRows } from './challenge';
import { attackTarget, beforeStart, findCard, partsOf, StackKind, stackLine, type LinePart, type Names } from './stack';
import { playerOf } from './table';
import type { Aiming } from './ui';

// BannerKind is the prompt a banner is about. "aim" is the player's own
// aim, before anything is sent (15.25).
export type BannerKind = 'turn' | 'respond' | 'act' | 'choose' | 'discard' | 'order' | 'throw' | 'aim';

// Banner: title says what to do, or whom the game waits for; hint adds
// what for. mine: the game waits for this player.
export interface Banner {
  kind: BannerKind;
  mine: boolean;
  player: number;
  title: string;
  hint?: string;
}

// promptBanner says what the game waits for now; nothing once it is
// over. aiming is the viewer's aim, if any.
export function promptBanner(
  view: GameView,
  you: number,
  n: Names,
  actions: Actions,
  aiming: Aiming | null = null,
): Banner | null {
  if (view.over) {
    return null;
  }
  if (aiming) {
    const card = findCard(view, aiming.source);
    return {
      kind: 'aim',
      mine: true,
      player: you,
      title: t('banner.aim'),
      hint: card ? t('banner.aim_for', { card: n.card(card) }) : t('banner.aim_cancel'),
    };
  }
  const w = view.waiting;
  const ask = asked(view, n);
  if (!ask) {
    return null;
  }
  if (w.player === you) {
    const hint = ask.kind === 'turn' ? (mustAttackLine(view, n) ?? turnHint(actions)) : tablePick(actions.choice) ? t('banner.pick_table') : ask.hint;
    return { kind: ask.kind, mine: true, player: w.player, title: ask.title, ...(hint ? { hint } : {}) };
  }
  // An offer of ¢ is told from each side: the question says "you" only
  // to its receiver (ADR 041, item 7.5).
  const gift = giftOffer(view);
  const other = !gift
    ? ask.other
    : gift.from === you
      ? t('banner.gift_yours', { n: gift.n })
      : t('banner.gift_other', { player: n.player(gift.from), n: gift.n });
  return { kind: ask.kind, mine: false, player: w.player, title: t('banner.waiting_for', { player: n.player(w.player) }), hint: other };
}

// giftOffer is the open offer of ¢ (ADR 041): the giver and the ¢, from
// the receiver's question; null when none is asked.
function giftOffer(view: GameView): { from: number; n: number } | null {
  const w = view.waiting;
  if (w.kind !== PromptKind.choose || w.purpose !== Purpose.gift) {
    return null;
  }
  const from = w.text?.args?.player;
  const n = w.text?.args?.n;
  return typeof from === 'object' && 'player' in from && typeof n === 'number' ? { from: from.player, n } : null;
}

// asked is the prompt in words: title and hint for the asked player,
// other for everyone else.
function asked(view: GameView, n: Names): { kind: BannerKind; title: string; hint?: string; other: string } | null {
  const { waiting: w, turn } = view;
  switch (w.kind) {
    case PromptKind.priority: {
      const top = (view.stack ?? []).at(-1);
      if (top) {
        const title = t('banner.respond');
        return { kind: 'respond', title, hint: t('banner.on_stack', { line: stackLine(top, view, n) }), other: title };
      }
      if (turn.active === w.player) {
        return { kind: 'turn', title: t('banner.your_turn'), other: t('banner.their_turn') };
      }
      return { kind: 'act', title: t('banner.act'), hint: t('banner.act_hint'), other: t('banner.act_other') };
    }
    case PromptKind.choose: {
      const title = choiceTitle(w, n);
      return { kind: 'choose', title, other: title };
    }
    case PromptKind.discard: {
      const count = w.count ?? 0;
      const title = t('discard.title', { n: count });
      return { kind: 'discard', title, other: title };
    }
    case PromptKind.order: {
      const title = choiceTitle(w, n);
      return { kind: 'order', title, other: title };
    }
    case PromptKind.throw: {
      const title = t('banner.throw');
      const label = say(w.text, n);
      return label
        ? { kind: 'throw', title, hint: t('banner.throw_for', { label }), other: t('banner.throw_for_other', { label }) }
        : { kind: 'throw', title, other: title };
    }
    default:
      return null;
  }
}

// turnHint lists what the player may do on their own turn, or says that
// only ending it is left (H-20).
function turnHint(actions: Actions): string {
  const { turn, cards } = actions;
  if (turn.idle) {
    return t('banner.idle');
  }
  const can = [
    cards.size > 0 ? t('banner.can.play') : '',
    turn.attack ? t('banner.can.attack') : '',
    turn.buy ? t('banner.can.buy') : '',
    turn.endTurn ? t('banner.can.end_turn') : '',
  ].filter(Boolean);
  if (can.length === 0) {
    return t('banner.pass');
  }
  const last = can.pop() ?? '';
  const words = can.length > 0 ? t('banner.can.or', { list: can.join(', '), last }) : last;
  return words.charAt(0).toLocaleUpperCase(language()) + words.slice(1);
}

// picking: the player picks a target on the table now, so the cards
// that answer glow and the rest dim (15.28). A choice counts once one
// of its options is on the table.
export function picking(actions: Actions, aiming: Aiming | null): boolean {
  return aiming !== null || (actions.choice?.options.some((o) => o.target) ?? false);
}

// tablePick: what to attack, what to buy, and a deck attack's slot are
// picked on the table, with no dialog (18.11, V-53), when every option
// is there. An option off the table, e.g. an empty slot, keeps it.
export function tablePick(choice: Actions['choice']): boolean {
  const table: number[] = [Purpose.attackTarget, Purpose.purchase, Purpose.monsterSlot];
  return !!choice && table.includes(choice.purpose) && choice.options.length > 0 && choice.options.every((o) => o.target);
}

// myMove: the board glows green, as the game waits for the viewer
// (15.95, V-52). Not while they aim or pick a target: then only the
// answers glow.
export function myMove(b: Banner | null, picks: boolean): boolean {
  return b?.mine === true && b.kind !== 'aim' && !picks;
}

// askedSeat is the player the game waits for, marked on their seat for
// everyone (15.95); -1 while it waits for nobody.
export function askedSeat(view: GameView): number {
  return view.over || view.waiting.kind === PromptKind.none ? -1 : view.waiting.player;
}

// stackPrompt is the banner's prompt as the stack panel's line (V-11):
// only for prompts other than priority, whose players the panel lists.
export function stackPrompt(b: Banner | null, n: Names): string | undefined {
  if (!b || b.kind === 'turn' || b.kind === 'respond' || b.kind === 'act') {
    return undefined;
  }
  return b.mine ? b.title : `${n.player(b.player)}: ${b.hint ?? ''}`;
}

// activity says what the active player is doing, for every other seat
// (15.30, V-21): their own play or use on top of the stack, the death
// penalty, an attack, a purchase, or thinking while the game waits for
// them. Only public state, so spectators get the same words. Nothing
// while the game waits for others with none of these going on.
// eslint-disable-next-line complexity -- a flat list of what a player may be doing, the first that fits wins
export function activity(view: GameView, n: Names): LinePart[] | null {
  // Before turn 1 nobody is active: the start-of-game choices and the
  // first-player roll (15.43, 19.142).
  if (view.over || beforeStart(view)) {
    return null;
  }
  const { active } = view.turn;
  const who: LinePart = { text: n.player(active), role: 'player', player: active };
  const card = (ref: string | undefined): LinePart => ({ text: ref ? n.card(ref) : t('stack.a_card'), role: 'card' });
  const w = view.waiting;
  const top = (view.stack ?? []).at(-1);
  if (top?.controller === active && top.kind === StackKind.loot) {
    return partsOf(t('activity.plays'), { player: who, card: card(top.card) });
  }
  if (top?.controller === active && top.kind === StackKind.ability) {
    return partsOf(t('activity.uses'), { player: who, card: card(top.card ?? top.source_card ?? findCard(view, top.source)) });
  }
  const penalty =
    (top?.kind === StackKind.penalty && top.target.player === active) ||
    (w.player === active && w.kind === PromptKind.choose && (w.purpose === Purpose.penaltyItem || w.purpose === Purpose.penaltyLoot));
  if (penalty) {
    return partsOf(t('activity.penalty'), { player: who });
  }
  const { attack } = view;
  if (attack) {
    const target = attack.target ?? 0;
    if (target === 0) {
      return partsOf(attack.deck ? t('activity.attack_deck') : t('activity.attack'), { player: who });
    }
    return partsOf(t('activity.attack_target'), { player: who, target: attackTarget(view, target, n) });
  }
  if (view.buying) {
    return partsOf(t('activity.buying'), { player: who });
  }
  if (w.player === active && w.kind !== PromptKind.none) {
    return partsOf(t('activity.thinking'), { player: who });
  }
  return null;
}

// fighters are the cards in a fight, framed red for everyone (15.31,
// F-19): the active player's character and what it attacks, once the
// target is chosen.
export function fighters(view: GameView): number[] {
  const target = view.attack?.target ?? 0;
  const attacker = playerOf(view, view.turn.active)?.character.id;
  if (view.over || target === 0 || attacker === undefined) {
    return [];
  }
  return [attacker, target];
}

// Forced is an attack the active player still owes this turn (19.180 –
// 19.182): on a monster (Monster Manual), on one of a few (Boss Rush!'s
// bosses, Friendly Ball's monster; 19.241), on the monster deck (Ambush,
// I Am Error), or on anything (Envy); left is how many attacks they
// owe, deck ones too. random: an attack on a random minion (Pilfering
// Krampus, Q-31, 18.35).
export interface Forced {
  targets: number[];
  deck: boolean;
  left: number;
  random: boolean;
}

// forcedAttack is what the turn owes, or null: the engine says it, by the
// checks it enforces, so a guarded boss is none (view.owed, 37.26).
export function forcedAttack(view: GameView): Forced | null {
  if (view.over || beforeStart(view)) {
    return null;
  }
  if (!view.owed) {
    return owedByTurn(view);
  }
  const { targets = [], deck = false, left = 0, random = false } = view.owed;
  return targets.length > 0 || deck || left > 0 || random ? { targets, deck, left, random } : null;
}

// owedByTurn works the owed attack out from the turn's fields, for the
// records and servers from before view.owed; it stays as it is. A named
// card counts only while it is on the table, on top of its slot: once it
// leaves or lies covered (R-ZONE-10), it is no target (19.241).
// must_attack_one_of_cards names cards, so a boss that comes up from
// under a dead one counts (owner, 2026-11-24); older records name
// objects in must_attack_one_of. With none of them left, that duty is
// gone. Several duties of a kind (the *_more fields) all stay owed, and
// the attacker picks among them (Q-82, 19.298).
function owedByTurn(view: GameView): Forced | null {
  const { turn } = view;
  // Monster Manual's monsters come before every other duty (Q-76).
  const manual = [turn.manual_attack ?? 0, ...(turn.manual_more ?? [])].filter((id, i, all) => id !== 0 && all.indexOf(id) === i && onTable(view, id));
  if (manual.length > 0) {
    return { targets: manual, deck: false, left: turn.must_attacks ?? 0, random: false };
  }
  const cards = [...(turn.must_attack_one_of_cards ?? []), ...(turn.must_attack_more_of ?? []).flat()];
  const named = [turn.must_attack ?? 0, ...(turn.must_attack_more ?? []), ...(turn.must_attack_one_of ?? []), ...cardsOnTable(view, cards)];
  const targets = named.filter((id, i) => id !== 0 && named.indexOf(id) === i && onTable(view, id));
  const deck = (turn.must_attack_deck ?? 0) > 0;
  const left = turn.must_attacks ?? 0;
  const random = view.random_attack ?? false;
  return targets.length > 0 || deck || left > 0 || random ? { targets, deck, left, random } : null;
}

// onTable: an object is a monster in a slot or a player's character,
// what a forced attack may name (Lust for Blood names a character).
function onTable(view: GameView, id: number): boolean {
  return monsterRows(view).some((s) => s.top?.id === id) || view.players.some((p) => p.character.id === id);
}

// cardsOnTable are the objects on the table, as onTable, whose card is
// one of cards: the monsters on top of their slots, then the characters.
function cardsOnTable(view: GameView, cards: string[]): number[] {
  if (cards.length === 0) {
    return [];
  }
  const on = [...monsterRows(view).map((s) => s.top), ...view.players.map((p) => p.character)];
  return on.flatMap((c) => (c && cards.includes(c.card) ? [c.id] : []));
}

// mustTargets are the cards marked as owed an attack, for everyone.
export function mustTargets(view: GameView): number[] {
  return forcedAttack(view)?.targets ?? [];
}

// mustAttackLine is the turn banner's line for a forced attack: "You
// must attack: Gaper (2 left)", or "Monstro or Widow" when one of a few
// will do (Boss Rush!, 19.241). The deck comes first, as the engine
// asks for it first. None while an attack is open: its target is
// being picked or fought.
export function mustAttackLine(view: GameView, n: Names): string | undefined {
  const f = forcedAttack(view);
  if (!f || view.attack) {
    return undefined;
  }
  const named = () => f.targets.map((id) => attackTarget(view, id, n).text).reduce((a, b) => t('banner.either', { a, b }));
  const target = f.deck ? t('banner.monster_deck') : f.targets.length > 0 ? named() : f.random ? t('banner.random_minion') : '';
  if (!target) {
    return t('banner.must_attack_any', { n: f.left });
  }
  return f.left > 0 ? t('banner.must_attack_left', { target, n: f.left }) : t('banner.must_attack', { target });
}

// mustAttackTip is the attack button's line while the viewer owes an
// attack (18.35, ADR 037 item 7): the banner's line, so it names the
// same target: a monster, a player, the monster deck, or a random
// minion. The button turns red while there is one; only on own turn.
export function mustAttackTip(view: GameView, you: number, n: Names): string | undefined {
  return view.turn.active === you ? mustAttackLine(view, n) : undefined;
}
