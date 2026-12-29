// The host screen's remembered setup (UC-03), kept in the settings.
import type { Difficulty, Options, TeamMode } from './protocol';
import { baseGame, sortSets } from './sets';

// HostSetup is a remembered host screen; seats 0 and sets null mean
// "not set yet". The password is never kept (N-14).
export interface HostSetup {
  seats: number;
  sets: string[] | null;
  detailed: boolean;
  response_timer: number;
  no_bonus_souls: boolean;
  no_deck_ratios: boolean;
  // room_deck plays with the room deck (R-SETUP-16); off by default.
  room_deck: boolean;
  // random_seats seats the players in a random order at the start.
  random_seats: boolean;
  // rollback is the rollback mode (ADR 020); '': Disabled.
  rollback: string;
  // picking is how characters are dealt (GS-01): '' one random each,
  // 'draft' a draft.
  picking: string;
  // draft_size is the characters a draft offers; 0: the default.
  draft_size: number;
  // mode is the game mode (ADR 028, ADR 040): '' a regular game,
  // 'challenge' a co-op challenge, 'aabb' or 'abab' a 2 vs 2 game. An
  // older settings file loads a regular game.
  mode: string;
  // challenge and difficulty are the last challenge and its difficulty,
  // e.g. 'krampus' and 'hard'; '': not set yet.
  challenge: string;
  difficulty: string;
  // no_give_cents: players may not give ¢ (ADR 041, item 1.6); an
  // older settings file loads giving on.
  no_give_cents: boolean;
}

// noHostSetup is the setup before the first host.
export const noHostSetup: HostSetup = {
  seats: 0,
  sets: null,
  detailed: false,
  response_timer: 0,
  no_bonus_souls: false,
  no_deck_ratios: false,
  room_deck: false,
  random_seats: false,
  rollback: '',
  picking: '',
  draft_size: 0,
  mode: '',
  challenge: '',
  difficulty: '',
  no_give_cents: false,
};

// ChallengeChoice is a challenge the host screen offers, with its
// difficulties, easiest first (the bridge's ChallengeInfo).
export interface ChallengeChoice {
  id: string;
  difficulties: Difficulty[];
}

// ChallengePick is the chosen challenge and difficulty.
export interface ChallengePick {
  challenge: string;
  difficulty: Difficulty;
}

// pickChallenge picks the remembered challenge and difficulty when the
// app still knows them, else the first challenge and its easiest
// difficulty; null when the app knows none.
export function pickChallenge(list: ChallengeChoice[], challenge: string, difficulty: string): ChallengePick | null {
  const c = list.find((x) => x.id === challenge) ?? list.at(0);
  if (!c) {
    return null;
  }
  const d = c.difficulties.find((x) => x === difficulty) ?? c.difficulties.at(0);
  return d ? { challenge: c.id, difficulty: d } : null;
}

// challengeSeats are a challenge's seats: exactly 2 (ADR 028, R-COOP).
export const challengeSeats = 2;

// teamSeats are a 2 vs 2 game's seats: exactly 4 (ADR 040, item 1.2).
export const teamSeats = 4;

// HostMode is the host screen's play mode: one select, so a challenge
// and 2 vs 2 never go together (ADR 040, item 1.2).
export type HostMode = 'regular' | 'challenge' | TeamMode;

// hostMode is the remembered mode as the select shows it; an unknown
// one (an older or newer file) is a regular game.
export function hostMode(saved: string): HostMode {
  return saved === 'challenge' || saved === 'aabb' || saved === 'abab' ? saved : 'regular';
}

// savedMode is the mode as the settings keep it: '' a regular game.
export function savedMode(mode: HostMode): string {
  return mode === 'regular' ? '' : mode;
}

// teamsOf is the team mode to send; null when the mode has no teams.
export function teamsOf(mode: HostMode): TeamMode | null {
  return mode === 'aabb' || mode === 'abab' ? mode : null;
}

// createOptions are the create message's options (GS-10, ADR 028).
// The simple setup sends none, unless it is a challenge or 2 vs 2: the
// challenge and difficulty, or the team mode, always go. A challenge
// sends no bonus souls and no giving choice: the server plays it without
// them (R-COOP-06). The room deck goes only with rooms in the sets
// (R-SETUP-16).
export function createOptions(detailed: boolean, options: Options, rooms: boolean, challenge: ChallengePick | null, teams: TeamMode | null = null): Options | undefined {
  const sent: Options | undefined = detailed ? { ...options, room_deck: rooms && !!options.room_deck } : undefined;
  if (!challenge) {
    return teams ? { ...sent, teams } : sent;
  }
  const out: Options = { ...sent, challenge: challenge.challenge, difficulty: challenge.difficulty };
  delete out.no_bonus_souls;
  delete out.no_give_cents;
  return out;
}

// HostForm is what the host screen's fields hold, apart from the card
// sets, which wait for the app's list, and the password.
export interface HostForm {
  // seats are the players of a regular game; hostPlan has the real ones.
  seats: number;
  detailed: boolean;
  mode: HostMode;
  challenge: string;
  difficulty: string;
  options: Options;
}

// formOf fills the form from the remembered setup. The detailed options
// start the same as the simple setup.
export function formOf(last: HostSetup): HostForm {
  return {
    seats: last.seats || 2,
    detailed: last.detailed,
    mode: hostMode(last.mode),
    challenge: last.challenge,
    difficulty: last.difficulty,
    options: {
      // Random stays the default; a draft is remembered (GS-01, 14.11).
      picking: last.picking === 'draft' ? 'draft' : 'random',
      draft_size: last.draft_size || 3,
      ban_rounds: 0,
      ban_timer: 0,
      response_timer: last.response_timer,
      no_bonus_souls: last.no_bonus_souls,
      no_deck_ratios: last.no_deck_ratios,
      no_give_cents: last.no_give_cents,
      room_deck: last.room_deck,
      random_seats: last.random_seats,
      rollback: last.rollback === 'soft' || last.rollback === 'god' ? last.rollback : undefined,
    },
  };
}

// setupOf is the form as the settings remember it. known is the
// challenge the form shows, the app's first one when none was picked.
export function setupOf({ seats, detailed, mode, options }: HostForm, sets: string[], known: ChallengePick | null): HostSetup {
  return {
    seats,
    sets,
    detailed,
    response_timer: options.response_timer ?? 0,
    no_bonus_souls: options.no_bonus_souls ?? false,
    no_deck_ratios: options.no_deck_ratios ?? false,
    room_deck: options.room_deck ?? false,
    random_seats: options.random_seats ?? false,
    rollback: options.rollback ?? '',
    picking: options.picking === 'draft' ? 'draft' : '',
    draft_size: options.draft_size ?? 3,
    mode: savedMode(mode),
    challenge: known?.challenge ?? '',
    difficulty: known?.difficulty ?? '',
    no_give_cents: options.no_give_cents ?? false,
  };
}

// HostPlan is the game the form makes with the challenges this app knows.
export interface HostPlan {
  // known is the challenge the form would play; null: the app has none.
  known: ChallengePick | null;
  // pick is the challenge to send, teams the 2 vs 2 order; null: none.
  pick: ChallengePick | null;
  teams: TeamMode | null;
  // shown is the mode to show: a challenge the app can't offer shows as
  // a regular game.
  shown: HostMode;
  // playing are the game's seats: a challenge and 2 vs 2 fix them.
  playing: number;
  // levels are the known challenge's difficulties.
  levels: Difficulty[];
}

export function hostPlan({ mode, seats, challenge, difficulty }: HostForm, challenges: ChallengeChoice[]): HostPlan {
  const known = pickChallenge(challenges, challenge, difficulty);
  const pick = mode === 'challenge' ? known : null;
  const teams = teamsOf(mode);
  return {
    known,
    pick,
    teams,
    shown: mode === 'challenge' && !pick ? 'regular' : mode,
    playing: pick ? challengeSeats : teams ? teamSeats : seats,
    levels: challenges.find((c) => c.id === known?.challenge)?.difficulties ?? [],
  };
}

// allSets are the sets to offer: this app's, always with the Base Game.
export function allSets(sets: string[]): string[] {
  return sortSets(sets.includes(baseGame) ? sets : [baseGame, ...sets]);
}

// tickedSets are the sets ticked at first: every one the first time, else
// the remembered ones this app still has; always the Base Game.
export function tickedSets(all: string[], remembered: string[] | null): string[] {
  const kept = remembered === null ? all : all.filter((c) => remembered.includes(c));
  return kept.includes(baseGame) ? kept : [baseGame, ...kept];
}
