// Saved games in tests: save a running game, change it on disk, and
// continue it, so a test gets the card it needs (15.25).
import { expect, type Locator, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { untilCardsStill } from './game';
import { serverPort } from './server';
import { serverDir } from './run';
import { tr, trRe } from './locale';

// gameID is the id of the page's table, which names its save file.
export async function gameID(page: Page): Promise<string> {
  return page.evaluate(() => {
    const store = window.fourSouls.store;
    return store.getState().lobby.table?.game ?? '';
  });
}

// NEXT_ATTACK_ROLL is the engine's StatNextAttackRoll (statics.go).
const NEXT_ATTACK_ROLL = 18;

// GAINED_END_OF_TURN is the engine's GainEndOfTurn (state.go).
const GAINED_END_OF_TURN = 1;

// giveCard rewrites a saved game: the active player's first hand card
// becomes the card, and their first card in play becomes item, if given
// (15.92). nextRoll gives the active player +1 to their next attack roll
// this turn from the first monster, as Round Worm does (15.93). sets
// adds card sets to the game, by code and engine name ({ r: 'Requiem' }),
// so a card of a set not dealt can be given (14.15). gained, with an
// item, is a card whose abilities the item has till end of turn (Glitch,
// 19.106). monster, if given, becomes the top card of the first monster
// slot (19.113); a list gives each slot its card, in slot order (19.127).
export function giveCard(
  game: string,
  card: string,
  item?: string,
  nextRoll = false,
  sets: Record<string, string> = {},
  gained?: string,
  monster?: string | string[],
) {
  editSave(game, (save) => {
    giveIn(save as unknown as GiveSave, card, item, nextRoll, sets, gained, monster);
  });
}

// GiveSave is the part of a save giveCard changes.
interface GiveSave {
  sets: string[];
  state: {
    sets: string[];
    turn: { active: number };
    players: { hand: number[]; in_play: number[] }[];
    objects: { card: string; gained?: string; gained_till?: number }[];
    monsters: { cards: number[] }[];
    boosts?: { stat: number; player: number; amount: number; source?: number }[];
  };
}

// editSave reads a saved game, lets edit change it, and writes it back.
// The test server keeps saves in the run's folder (run.ts).
export function editSave(game: string, edit: (save: Record<string, unknown>) => void) {
  const file = join(serverDir(serverPort()), 'saves', `${game}.fssave`);
  const save = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  edit(save);
  writeFileSync(file, JSON.stringify(save));
}

function giveIn(
  save: GiveSave,
  card: string,
  item: string | undefined,
  nextRoll: boolean,
  sets: Record<string, string>,
  gained: string | undefined,
  monster: string | string[] | undefined,
) {
  const { state } = save;
  const player = state.players[state.turn.active];
  const id = player?.hand[0];
  const obj = id === undefined ? undefined : state.objects[id];
  if (!obj) {
    throw new Error('the active player has no hand card');
  }
  obj.card = card;
  if (item !== undefined) {
    const at = player?.in_play[0];
    const held = at === undefined ? undefined : state.objects[at];
    if (!held) {
      throw new Error('the active player has no card in play');
    }
    held.card = item;
    if (gained !== undefined) {
      held.gained = gained;
      held.gained_till = GAINED_END_OF_TURN;
    }
  }
  if (nextRoll) {
    const source = state.monsters[0]?.cards.at(-1);
    state.boosts = [...(state.boosts ?? []), { stat: NEXT_ATTACK_ROLL, player: state.turn.active, amount: 1, ...(source === undefined ? {} : { source }) }];
  }
  // A list covers every slot; one name only the first.
  const monsters = monster === undefined ? [] : Array.isArray(monster) ? monster : [monster];
  const slots = Array.isArray(monster) ? state.monsters.length : monsters.length;
  for (let i = 0; i < slots; i++) {
    const top = state.monsters[i]?.cards.at(-1);
    const slot = top === undefined ? undefined : state.objects[top];
    const ref = monsters[i];
    if (!slot || ref === undefined) {
      throw new Error(`monster slot ${String(i + 1)}: empty, or no monster given for it`);
    }
    slot.card = ref;
  }
  for (const [code, name] of Object.entries(sets)) {
    save.sets.push(code);
    state.sets.push(name);
  }
}

// saveAndContinue: the host saves, the active player gets the card (and
// the item in play, the monster slots' top cards), then everyone comes
// back to it.
export async function saveAndContinue(
  pages: Page[],
  card = 'bomb',
  item?: string,
  nextRoll = false,
  sets: Record<string, string> = {},
  gained?: string,
  monster?: string | string[],
) {
  await saveEditContinue(pages, (game) => {
    giveCard(game, card, item, nextRoll, sets, gained, monster);
  });
}

// savedRow is the game's row in page's list of saved games, found by its
// id: other tests' saves are in the list too, and names may repeat.
export function savedRow(page: Page, game: string): Locator {
  return page.locator(`li[data-save="${game}"]`);
}

// continueSave opens the saved game on the page's games screen, and
// waits until the page sits at its table, so the next page finds it
// open. The click goes to the button, not to a point: other tests' rows
// move it, and a click where it was is lost (19.14, 19.280).
// save.spec.ts clicks as a player does.
export async function continueSave(page: Page, game: string): Promise<void> {
  const go = savedRow(page, game).getByRole('button', { name: tr('lobby.games.continue') });
  await expect(go).toBeEnabled();
  await go.dispatchEvent('click');
  await expect.poll(() => gameID(page), { message: `the page sits at saved game ${game}` }).toBe(game);
}

// saveEditContinue: the host saves, edit changes the save of that game
// on disk, then everyone comes back to it (14.13).
export async function saveEditContinue(pages: Page[], edit: (game: string) => void) {
  const [host] = pages;
  if (!host) {
    throw new Error('no pages');
  }
  const game = await gameID(host);
  await host.getByRole('button', { name: tr('game_menu.button') }).click();
  await host.getByRole('button', { name: tr('game_menu.save') }).click();
  for (const page of pages) {
    await expect(page.getByText(tr('lobby.games.saved'))).toBeVisible();
  }
  edit(game);
  // Back from the Games list is the LAN screen, with Continue (19.250).
  await host.getByRole('button', { name: tr('lobby.back') }).click();
  await host.getByRole('button', { name: tr('host.continue_saved') }).click();
  for (const page of pages) {
    await continueSave(page, game);
  }
  for (const page of pages) {
    await page.getByRole('button', { name: tr('lobby.seats.ready'), exact: true }).click();
  }
  for (const page of pages) {
    await expect(page.getByRole('main', { name: new RegExp(`^${trRe('game.turn').source}`) })).toBeVisible();
  }
  // The table is drawn anew: with animations, its cards pop in (19.247).
  await Promise.all(pages.map((page) => untilCardsStill(page)));
}

// The engine's numbers (state.go): the monster deck, the in-play zone,
// the soul role.
const MONSTER_DECK = 2;
const ZONE_IN_PLAY = 4;
const ROLE_SOUL = 5;

// oneSoulBosses are Base Game bosses whose card shows one soul icon
// (card_db b2.json) and does nothing as a soul. A soul counts its
// printed value, 0 without an icon (R-CARD-18, S-DCR #27, 19.256), so
// a plain monster made a soul counts nothing (19.275). The e2e has no
// card data, so the list names them; every game deals the Base Game.
const oneSoulBosses = new Set([
  'carrion_queen', 'chub', 'conquest', 'daddy_long_legs', 'dark_one', 'death', 'envy', 'famine',
  'gemini', 'gluttony', 'greed', 'gurdy', 'gurdy_jr', 'larry_jr', 'little_horn', 'lust',
  'mask_of_infamy', 'mega_fatty', 'monstro', 'peep', 'pestilence', 'pin', 'pride', 'rag_man',
  'scolex', 'sloth', 'the_bloat', 'the_duke_of_flies', 'the_haunt', 'war', 'wrath',
]);

// SoulSave is the part of a save giveSouls changes.
export interface SoulSave {
  state: {
    turn: { active: number };
    players: { in_play: number[] }[];
    objects: { card: string; zone: { kind: number }; role?: number; controller: number }[];
    decks: number[][];
  };
}

// giveSouls makes n one-soul bosses of the monster deck, the topmost
// first, souls of the active player: the players then hold n souls
// between them. Taken from the deck, they leave no copy behind.
export function giveSouls(save: SoulSave, n: number) {
  const { state } = save;
  const p = state.turn.active;
  const player = state.players[p];
  const deck = state.decks[MONSTER_DECK] ?? [];
  const ids = deck.filter((id) => oneSoulBosses.has(state.objects[id]?.card ?? '')).slice(-n);
  if (!player || ids.length < n) {
    throw new Error(`giveSouls: ${String(ids.length)} one-soul bosses in the monster deck, ${String(n)} needed`);
  }
  for (const id of ids.reverse()) {
    deck.splice(deck.indexOf(id), 1);
    Object.assign(state.objects[id] ?? {}, { zone: { kind: ZONE_IN_PLAY }, role: ROLE_SOUL, controller: p });
    player.in_play.push(id);
  }
}

// giveZeroSoul makes the topmost monster deck card that is no one-soul
// boss a soul of the active player, as Pooter: a basic monster without
// a soul icon, so the soul is worth 0 (R-CARD-18, 19.256, 19.269).
// Another Pooter takes the old card, so each card stays one of a kind.
// It returns the soul's object id.
export function giveZeroSoul(save: SoulSave): number {
  const { state } = save;
  const p = state.turn.active;
  const player = state.players[p];
  const deck = state.decks[MONSTER_DECK] ?? [];
  const id = deck.findLast((i) => !oneSoulBosses.has(state.objects[i]?.card ?? ''));
  const obj = id === undefined ? undefined : state.objects[id];
  if (!player || id === undefined || !obj) {
    throw new Error('giveZeroSoul: no monster in the monster deck');
  }
  for (const other of state.objects) {
    if (other.card === 'pooter') {
      other.card = obj.card;
    }
  }
  deck.splice(deck.indexOf(id), 1);
  Object.assign(obj, { card: 'pooter', zone: { kind: ZONE_IN_PLAY }, role: ROLE_SOUL, controller: p });
  player.in_play.push(id);
  return id;
}
