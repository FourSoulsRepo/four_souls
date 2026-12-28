// Helpers for the unit tests; app code never imports them.
import type { Sounds } from './bridge';
import type { Envelope, ServerMessages } from './protocol';

// must is a value a test needs, e.g. the first of a list; a missing one
// fails the test here. App code narrows instead (FR-89).
export function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('the test needs a value here, and there is none');
  }
  return value;
}

// message is a server message with only the fields a test needs.
export function message<K extends keyof ServerMessages>(type: K, data: Partial<ServerMessages[K]> = {}, id?: number): Envelope {
  return { type, data: data as ServerMessages[K], ...(id === undefined ? {} : { id }) } as Envelope;
}

// noSounds is each sound with no file, as without the private images.
export const noSounds: Sounds = {
  attackHit: [],
  effectCast: [],
  effectImpact: [],
  diceRoll: [],
  lootDraw: [],
  playerDied: [],
  treasureGain: [],
  soulGain: [],
  attackHit2: [],
  attackHit3: [],
  lootLand: [],
  lootDrawOther: [],
  dragBed: [],
  dragAir: [],
  turnStart: [],
  cardPlayOther: [],
  endTurnCue: [],
  timerTick: [],
  timerLast: [],
  choiceDeal: [],
  choicePick: [],
  cardGrab: [],
  aimCancel: [],
  playRefused: [],
  historyHover: [],
  choiceUnpick: [],
  choiceConfirm: [],
};
