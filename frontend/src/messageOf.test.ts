import { describe, expect, it } from 'vitest';
import { deckRatiosText, messageOf } from './messageOf';

describe('messageOf', () => {
  it('reads strings, errors and anything else', () => {
    expect(messageOf('bad')).toBe('bad');
    expect(messageOf(new Error('worse'))).toBe('worse');
    expect(messageOf(42)).toBe('something went wrong');
  });

  // Go's message as JSON (internal/msgerr, ADR 021); its words are en.json's.
  it("says Go's message in the player's language", () => {
    const key = '{"key":"error.nickname_length","args":{"n":20}}';
    expect(messageOf(key)).toBe('nickname must be 1–20 characters');
    expect(messageOf(new Error(key))).toBe('nickname must be 1–20 characters');
    expect(messageOf(`[${key}]`)).toBe('nickname must be 1–20 characters');
  });

  it.each(['{"key"', '{"key":5}', '{"other":"x"}', '[{"key":5}]'])('keeps a text that only looks like one: %s', (text) => {
    expect(messageOf(text)).toBe(text);
  });
});

describe('deckRatiosText (GS-07)', () => {
  it('joins the short groups into the head line', () => {
    const why = JSON.stringify([
      { key: 'refuse.deck_ratios', args: { n: 4 } },
      { key: 'refuse.ratio.butter_beans', args: { have: 3, need: 5 } },
      { key: 'refuse.ratio.butter_beans', args: { have: 1, need: 2 } },
    ]);
    expect(deckRatiosText(why)).toBe('Too few cards in these sets for 4 players: Butter Beans 3 of 5, Butter Beans 1 of 2.');
  });

  it('shows any other text as it is', () => {
    expect(deckRatiosText('no cards')).toBe('no cards');
    expect(deckRatiosText('')).toBe('');
  });
});
