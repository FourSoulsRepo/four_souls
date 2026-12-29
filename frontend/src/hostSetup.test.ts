import { describe, expect, it } from 'vitest';
import { allSets, createOptions, formOf, hostMode, hostPlan, noHostSetup, pickChallenge, savedMode, setupOf, teamsOf, tickedSets, type ChallengeChoice, type HostForm, type HostSetup } from './hostSetup';
import type { Options } from './protocol';

const krampus: ChallengeChoice = { id: 'krampus', difficulties: ['normal', 'hard', 'ultra'] };
const detailed: Options = { picking: 'random', draft_size: 3, response_timer: 90, no_bonus_souls: true, no_give_cents: true, room_deck: true };

describe('pickChallenge', () => {
  it('keeps the remembered challenge and difficulty', () => {
    expect(pickChallenge([krampus], 'krampus', 'hard')).toEqual({ challenge: 'krampus', difficulty: 'hard' });
  });
  it('falls back to the first challenge at its easiest difficulty', () => {
    expect(pickChallenge([krampus], '', '')).toEqual({ challenge: 'krampus', difficulty: 'normal' });
    expect(pickChallenge([krampus], 'gone', 'hard')).toEqual({ challenge: 'krampus', difficulty: 'hard' });
    expect(pickChallenge([krampus], 'krampus', 'insane')).toEqual({ challenge: 'krampus', difficulty: 'normal' });
  });
  it('is null when the app knows no challenge', () => {
    expect(pickChallenge([], 'krampus', 'hard')).toBeNull();
    expect(pickChallenge([{ id: 'x', difficulties: [] }], 'x', '')).toBeNull();
  });
});

describe('createOptions', () => {
  it('sends no options in a simple regular game (GS-10)', () => {
    expect(createOptions(false, detailed, true, null)).toBeUndefined();
  });
  it('sends the detailed options in a regular game; rooms only with rooms', () => {
    expect(createOptions(true, detailed, true, null)).toEqual(detailed);
    expect(createOptions(true, detailed, false, null)).toEqual({ ...detailed, room_deck: false });
  });
  it('sends a challenge from the simple setup too', () => {
    expect(createOptions(false, detailed, true, { challenge: 'krampus', difficulty: 'hard' })).toEqual({ challenge: 'krampus', difficulty: 'hard' });
  });
  it('sends a challenge with the detailed options, without bonus souls or giving', () => {
    const got = createOptions(true, detailed, true, { challenge: 'krampus', difficulty: 'ultra' });
    expect(got).toEqual({ picking: 'random', draft_size: 3, response_timer: 90, room_deck: true, challenge: 'krampus', difficulty: 'ultra' });
    expect(got).not.toHaveProperty('no_bonus_souls');
    expect(got).not.toHaveProperty('no_give_cents');
  });
  it('sends 2 vs 2 from the simple setup too (ADR 040)', () => {
    expect(createOptions(false, detailed, true, null, 'aabb')).toEqual({ teams: 'aabb' });
  });
  it('sends 2 vs 2 with the detailed options', () => {
    expect(createOptions(true, detailed, true, null, 'abab')).toEqual({ ...detailed, teams: 'abab' });
  });
});

describe('play mode (ADR 040, item 8.1)', () => {
  it('reads the remembered mode; an unknown one is a regular game', () => {
    expect(hostMode('')).toBe('regular');
    expect(hostMode('challenge')).toBe('challenge');
    expect(hostMode('aabb')).toBe('aabb');
    expect(hostMode('abab')).toBe('abab');
    expect(hostMode('chaos')).toBe('regular');
  });
  it('keeps a regular game as an empty mode', () => {
    expect(savedMode('regular')).toBe('');
    expect(savedMode('abab')).toBe('abab');
    expect(savedMode('challenge')).toBe('challenge');
  });
  it('sends teams only in 2 vs 2', () => {
    expect(teamsOf('aabb')).toBe('aabb');
    expect(teamsOf('abab')).toBe('abab');
    expect(teamsOf('regular')).toBeNull();
    expect(teamsOf('challenge')).toBeNull();
  });
});

describe('the host form', () => {
  // A remembered setup, and other values of each of its fields. A new
  // field without a line here fails the typecheck.
  const base: HostSetup = { ...noHostSetup, seats: 2, sets: ['b2'], draft_size: 3 };
  const values: { [K in keyof HostSetup]: HostSetup[K][] } = {
    seats: [2, 3, 4],
    sets: [['b2'], ['b2', 'g2', 'r']],
    detailed: [false, true],
    response_timer: [0, 60, 90, 120, 180],
    no_bonus_souls: [false, true],
    no_deck_ratios: [false, true],
    room_deck: [false, true],
    random_seats: [false, true],
    rollback: ['', 'soft', 'god'],
    picking: ['', 'draft'],
    draft_size: [2, 3, 4, 5],
    mode: ['', 'challenge', 'aabb', 'abab'],
    challenge: ['', 'krampus'],
    difficulty: ['', 'normal', 'hard', 'ultra'],
    no_give_cents: [false, true],
  };
  // The challenge goes round as the pick the form shows; '': none known.
  const known = (s: HostSetup) => (s.challenge ? pickChallenge([krampus], s.challenge, s.difficulty) : null);
  const again = (s: HostSetup) => setupOf(formOf(s), s.sets ?? [], known(s));
  const setup = (part: Partial<HostSetup>): HostSetup => {
    const s = { ...base, ...part };
    // A challenge and its difficulty come together.
    return { ...s, difficulty: s.challenge ? s.difficulty || 'normal' : '' };
  };

  it.each(Object.entries(values))('keeps every %s', (key, list) => {
    for (const value of list) {
      const s = setup({ challenge: key === 'difficulty' && value !== '' ? 'krampus' : '', [key]: value });
      expect(again(s)).toStrictEqual(s);
    }
  });

  it('keeps all the options at once, whichever are on', () => {
    const flags = ['detailed', 'no_bonus_souls', 'no_deck_ratios', 'room_deck', 'random_seats', 'no_give_cents'] as const;
    for (let bits = 0; bits < 2 ** flags.length; bits++) {
      const on = Object.fromEntries(flags.map((f, i) => [f, Math.floor(bits / 2 ** i) % 2 === 1]));
      const s = setup({ seats: 4, response_timer: 90, rollback: 'god', picking: 'draft', draft_size: 5, mode: 'challenge', challenge: 'krampus', difficulty: 'ultra', ...on });
      expect(again(s)).toStrictEqual(s);
    }
  });

  it('starts a first setup with two players, random characters and nothing else on', () => {
    const form = formOf(noHostSetup);
    expect(form).toMatchObject({ seats: 2, detailed: false, mode: 'regular' });
    expect(form.options).toEqual({ picking: 'random', draft_size: 3, ban_rounds: 0, ban_timer: 0, response_timer: 0, no_bonus_souls: false, no_deck_ratios: false, no_give_cents: false, room_deck: false, random_seats: false });
  });

  it('reads a value it does not know as the default', () => {
    const s = again({ ...base, picking: 'auction', rollback: 'divine', mode: 'chaos' });
    expect(s).toMatchObject({ picking: '', rollback: '', mode: '' });
  });
});

describe('hostPlan', () => {
  const form: HostForm = { ...formOf(noHostSetup), seats: 3 };

  it("plays a regular game with the form's seats", () => {
    expect(hostPlan(form, [krampus])).toMatchObject({ pick: null, teams: null, shown: 'regular', playing: 3 });
  });
  it('fixes the seats of a challenge at 2 and of 2 vs 2 at 4 (ADR 028, ADR 040)', () => {
    expect(hostPlan({ ...form, mode: 'challenge', difficulty: 'hard' }, [krampus])).toEqual({
      known: { challenge: 'krampus', difficulty: 'hard' },
      pick: { challenge: 'krampus', difficulty: 'hard' },
      teams: null,
      shown: 'challenge',
      playing: 2,
      levels: ['normal', 'hard', 'ultra'],
    });
    expect(hostPlan({ ...form, mode: 'abab' }, [krampus])).toMatchObject({ pick: null, teams: 'abab', shown: 'abab', playing: 4 });
  });
  it('shows a challenge the app does not have as a regular game', () => {
    expect(hostPlan({ ...form, mode: 'challenge' }, [])).toEqual({ known: null, pick: null, teams: null, shown: 'regular', playing: 3, levels: [] });
  });
});

describe("the host's card sets", () => {
  it('offers the Base Game always, in release order', () => {
    expect(allSets(['r', 'g2'])).toEqual(['b2', 'g2', 'r']);
    expect(allSets(['r', 'b2'])).toEqual(['b2', 'r']);
  });
  it('ticks every set the first time, then the remembered ones it still has', () => {
    const all = ['b2', 'g2', 'r'];
    expect(tickedSets(all, null)).toEqual(all);
    expect(tickedSets(all, ['b2', 'r', 'gone'])).toEqual(['b2', 'r']);
    expect(tickedSets(all, ['r'])).toEqual(['b2', 'r']);
  });
});
