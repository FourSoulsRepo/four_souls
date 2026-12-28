import { describe, expect, it } from 'vitest';
import gen from '../../cmd/cardgen/gen.go?raw';
import { abilityLine, artistsOf, cardName, deckKinds, iconText, inLanguage, kindOf, landscape, pileOf, textParts, translatorsOf, unknownCard } from './cards';
import { Deck } from './protocol';

const data = import.meta.glob<string>('../../pkg/card_db/data/*.json', { query: '?raw', import: 'default', eager: true });

// goKinds is Go's own table of printed types, read from its source
// (kinds in cmd/cardgen/gen.go).
const goKinds = new Map([...(/^var kinds = [^{]*\{([\s\S]*?)^\}/m.exec(gen)?.[1] ?? '').matchAll(/"([^"]+)":\s*"(\w+)"/g)].map((m) => [m[1], m[2]]));

// families are the client's kinds for the engine's: an event is in the
// monster deck (CardKind.Deck in its cards.go), and a challenge's rule
// card is in no deck.
const families = new Map(
  Object.entries({
    CharacterCard: 'character',
    TreasureCard: 'treasure',
    LootCard: 'loot',
    MonsterCard: 'monster',
    EventCard: 'monster',
    BonusSoulCard: 'soul',
    RoomCard: 'room',
    ChallengeCard: undefined,
  }),
);

describe('kindOf', () => {
  it("knows every type in the card data files as Go's table does (FR-74)", () => {
    const files = Object.values(data);
    expect(files.length).toBe(5); // b2, challenge, fsp2, g2, r
    const types = new Set(files.flatMap((f) => [...f.matchAll(/"type": "([^"]+)"/g)].map((m) => m[1])));
    expect(types.size).toBeGreaterThan(30);
    for (const type of types) {
      const go = goKinds.get(type) ?? 'not in cardgen';
      expect([...families.keys()], type).toContain(go);
      expect(kindOf(type ?? ''), type).toBe(families.get(go));
    }
  });
});

// Deck's numbers are Go's (contract.test.ts).
describe('deckKinds', () => {
  it('has each deck at its number', () => {
    expect(Object.fromEntries(deckKinds.map((k, i) => [k, i]))).toEqual(Deck);
  });
});

describe('cardName', () => {
  it("is the card's name, or its ref without data", () => {
    const cards = new Map([['the_bone', { ...unknownCard('the_bone'), name: 'The Bone' }]]);
    expect(cardName(cards, 'the_bone')).toBe('The Bone');
    expect(cardName(cards, 'other')).toBe('other');
  });
});

// R-ZONE-06: a card goes to its own deck's discard. R-CARD-40: The
// Harbingers start outside the game, in no deck; so do a challenge's
// bosses, set up apart (R-CHAL-02).
describe('pileOf', () => {
  it('gives a pile to every card of a deck only (37.30)', () => {
    expect(['Paid Treasure Card', 'Trinket Card', 'Curse Card', 'Bad Event Card', 'Room Card'].map(pileOf)).toEqual(['treasure', 'loot', 'monster', 'monster', 'room']);
    expect(['Character Card', 'Bonus Soul Card', 'Challenge Card', 'Challenge Boss Card', 'Outside Card'].map(pileOf)).toEqual(Array(5).fill(undefined));
  });
});

describe('landscape', () => {
  it('draws rooms and challenge cards landscape (14.13, 14.25)', () => {
    expect(['Room Card', 'Challenge Boss Card', 'Challenge Card'].every(landscape)).toBe(true);
    expect(['Basic Monster Card', 'Epic Boss Card', 'Character Card', 'Trinket Card', ''].some(landscape)).toBe(false);
  });

  it('keeps a challenge boss a monster', () => {
    expect(kindOf('Challenge Boss Card')).toBe('monster');
  });
});

describe('textParts', () => {
  it('splits icons out of the text', () => {
    expect(textParts('{Tap Effect}Roll. Gain {HP} now.')).toEqual([
      { icon: 'Tap Effect' },
      { text: 'Roll. Gain ' },
      { icon: 'HP' },
      { text: ' now.' },
    ]);
  });

  it('keeps text without icons, or with a stray brace, as is', () => {
    expect(textParts('Plain.')).toEqual([{ text: 'Plain.' }]);
    expect(textParts('a { b')).toEqual([{ text: 'a { b' }]);
    expect(textParts('')).toEqual([]);
  });
});

describe('iconText', () => {
  it('shortens effect icons', () => {
    expect(iconText('Tap Effect')).toBe('↷');
    expect(iconText('LV10 Effect')).toBe('LV10');
    expect(iconText('ATK')).toBe('ATK');
  });
});

describe('unknownCard', () => {
  it('shows the ref as its name', () => {
    expect(unknownCard('fan_card').name).toBe('fan_card');
  });
});

describe('abilityLine', () => {
  it('splits a line into its cost icon, cost, and effect', () => {
    expect(abilityLine('↷: Put a counter on this.')).toEqual({ icon: 'tap', effect: 'Put a counter on this.' });
    expect(abilityLine('Pay 5¢: Deal 1 damage.')).toEqual({ icon: 'paid', cost: 'Pay 5¢', effect: 'Deal 1 damage.' });
    expect(abilityLine('Gain 1¢.')).toEqual({ effect: 'Gain 1¢.' });
  });
});

describe('inLanguage', () => {
  const isaac = { ...unknownCard('isaac'), name: 'Isaac', names: { en: 'Isaac', ru: 'Исаак' }, translators: { ru: ['Alchba', 'Mitboy'] } };

  it('names a card in the chosen language, English if missing (LO-06)', () => {
    expect(inLanguage(isaac, 'ru').name).toBe('Исаак');
    expect(inLanguage(inLanguage(isaac, 'ru'), 'en').name).toBe('Isaac');
    expect(inLanguage(isaac, 'qps').name).toBe('Isaac');
    expect(inLanguage(unknownCard('x'), 'ru').name).toBe('x');
  });

  it('pictures a card in the chosen language, English if missing (16.6)', () => {
    const pictured = { ...isaac, image: '/cardimg/en/b2/isaac.webp', images: { en: '/cardimg/en/b2/isaac.webp', ru: '/cardimg/ru/b2/isaac.webp' } };
    expect(inLanguage(pictured, 'ru').image).toBe('/cardimg/ru/b2/isaac.webp');
    expect(inLanguage(inLanguage(pictured, 'ru'), 'en').image).toBe('/cardimg/en/b2/isaac.webp');
    expect(inLanguage(pictured, 'de').image).toBe('/cardimg/en/b2/isaac.webp');
    expect(inLanguage({ ...pictured, images: { en: pictured.image } }, 'ru').image).toBe('/cardimg/en/b2/isaac.webp');
    expect(inLanguage({ ...pictured, image: '', images: {} }, 'ru').image).toBe('');
  });

  // Isaac's lines are b2.json's text.en and text.ru (29.1); the D6's
  // Russian footnote prints the keyword only, as the Russian cards do.
  const en = { effects: ['{Tap Effect}Play an additional loot card this turn.'], footnotes: [] };
  const ru = { effects: ['{Tap Effect}Разыграй дополнительную карту добычи в этом ходу.'], footnotes: [] };
  const worded = { ...isaac, ...en, texts: { en, ru } };

  it('words a card in the chosen language, English if missing (29.2)', () => {
    expect(inLanguage(worded, 'ru').effects).toEqual(ru.effects);
    expect(inLanguage(inLanguage(worded, 'ru'), 'en').effects).toEqual(en.effects);
    expect(inLanguage(worded, 'de').effects).toEqual(en.effects);
    // A record's card has no texts: it keeps its own lines.
    expect(inLanguage({ ...unknownCard('x'), effects: ['Gain 9¢.'] }, 'ru').effects).toEqual(['Gain 9¢.']);
  });

  it('falls back to the whole English text, never line by line (29.2)', () => {
    const two = { effects: ['Gain 1¢.', 'Loot 1.'], footnotes: [{ title: '-Eternal-', text: "This can't be destroyed." }] };
    // Russian with a name only has no texts.ru: every line stays English.
    const card = inLanguage({ ...isaac, ...two, texts: { en: two } }, 'ru');
    expect(card.name).toBe('Исаак');
    expect(card.effects).toEqual(two.effects);
    expect(card.footnotes).toEqual(two.footnotes);
  });

  it('keeps a footnote whose text is empty: its title alone (29.2)', () => {
    const d6en = { effects: ['{Tap Effect}Reroll.'], footnotes: [{ title: '-Eternal-', text: "This can't be destroyed." }] };
    const d6ru = { effects: ['{Tap Effect}Перебрось.'], footnotes: [{ title: '-Вечный-', text: '' }] };
    const d6 = inLanguage({ ...unknownCard('the_d6'), ...d6en, texts: { en: d6en, ru: d6ru } }, 'ru');
    expect(d6.footnotes).toEqual([{ title: '-Вечный-', text: '' }]);
  });

  it('credits translators only for a translated name (CD-06)', () => {
    expect(translatorsOf(isaac, 'ru')).toEqual(['Alchba', 'Mitboy']);
    expect(translatorsOf(isaac, 'en')).toEqual([]);
    expect(translatorsOf({ ...isaac, names: { en: 'Isaac' } }, 'ru')).toEqual([]);
  });

  // Go picks the names (Card.ArtistNames); no names means no zoom line
  // (CD-14, 20.24; ADR 027 "Credits" 10.5).
  it('credits the artists Go sent, or none', () => {
    expect(artistsOf({ ...isaac, artists: ['Rojen241'] })).toEqual(['Rojen241']);
    expect(artistsOf({ ...isaac, artists: [] })).toEqual([]);
    expect(artistsOf({ ...isaac, artists: undefined })).toEqual([]);
  });
});
