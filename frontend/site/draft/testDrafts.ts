// Drafts the tests of this folder share.
import type { Draft } from './model';

// Four seats, each with a character.
export const four: Draft = {
  players: 4,
  seats: [{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }, { character: 'judas' }],
};

// Two seats: Isaac has his starting item, Maggy none.
export const withD6: Draft = { players: 2, seats: [{ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] }, { character: 'maggy' }] };

// Two seats: Isaac's Lucky Foot is deactivated, Maggy holds Bomb!.
export const withLuckyFoot: Draft = {
  players: 2,
  seats: [
    { character: 'isaac', items: ['lucky_foot'], deactivated: ['lucky_foot'] },
    { character: 'maggy', hand: ['bomb'] },
  ],
};

// The draft that makes the setup and action of the b2 test file
// lucky-foot-bomb.
export const luckyFootBomb: Draft = {
  ...withLuckyFoot,
  seats: [withLuckyFoot.seats?.[0] ?? {}, { character: 'maggy' }],
  active: 0,
  stack: [
    { kind: 'roll', owner: 0, roll: 2 },
    { kind: 'play', owner: 0, card: 'bomb', choices: ['player 2 (maggy)'] },
    { kind: 'activate', owner: 0, card: 'lucky_foot', ability: 0, choices: ['ask.roll_of 2'] },
  ],
  goal: { kind: 'pass', choices: ['2'] },
};
