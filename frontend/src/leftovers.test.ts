import { describe, expect, it } from 'vitest';
import { leftovers, withoutNotes, type Built } from './leftovers';
import { textOf, type Entry } from './locale';

const table: Record<string, Entry> = {
  'menu.play': { text: 'Play', note: 'Button on the main menu that opens the game choices' },
  'cards.n': { text: { one: '{n} card', other: '{n} cards' }, note: 'Short' },
  'menu.quit': { text: 'Quit', note: 'Button on the main menu that closes the app' },
  'ask.close': { text: 'Close the app while friends play?', note: 'Close the app while friends play' },
};
const json = JSON.stringify(table);

const file = (part: Partial<Built>): Built => ({ name: 'app.js', text: '', sources: [], ...part });

describe('withoutNotes', () => {
  it('keeps every text and no note', () => {
    const left = JSON.parse(withoutNotes(json)) as Record<string, Entry>;
    expect(textOf(left)).toEqual(textOf(table));
    expect(Object.values(left).some((e) => 'note' in e)).toBe(false);
  });
});

describe('leftovers', () => {
  it('finds nothing in a clean build, nor in the one note that repeats a text', () => {
    expect(leftovers([file({ text: withoutNotes(json), sources: ['/src/locales/en.json', '/src/App.tsx'] })], json)).toEqual([]);
  });

  it('names the notes, however their strings are quoted', () => {
    for (const quote of ['"', "'", '`']) {
      const text = `x=[${Object.values(table).map((e) => `{note:${quote}${e.note}${quote}}`).join()}]`;
      expect(leftovers([file({ text })], json)).toEqual([
        '3 translator notes in app.js, e.g. "Button on the main menu that opens the game choices"',
      ]);
    }
  });

  it('names the server keys and the gallery, its styles too', () => {
    expect(leftovers([file({ sources: ['/src/locales/server-keys.json'] })], json)).toEqual(['server-keys.json in app.js']);
    expect(leftovers([file({ sources: ['/src/screens/CardGallery.tsx'] })], json)).toEqual(['the card gallery in app.js']);
    expect(leftovers([file({ name: 'app.css', text: '.gallery{overflow-y:auto}' })], json)).toEqual(['the card gallery in app.css']);
  });
});
