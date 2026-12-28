// Card display data and the pure helpers the Card component uses.
// The data comes from Go (Assets.Cards), from card_db.

export interface CardInfo {
  ref: string;
  set: string;
  type: string; // e.g. "Eternal Treasure Card"
  name: string; // in the chosen language; the store sets it (inLanguage)
  names?: Record<string, string>; // by language, English too (LO-02)
  translators?: Record<string, string[]>; // credited by language (CD-06)
  artists?: string[]; // this face's art, credited in every language (CD-14)
  // effects and footnotes are in the chosen language; the store sets
  // them (inLanguage) from texts, English too (29.2).
  effects: string[];
  footnotes: Footnote[];
  texts?: Record<string, CardText>;
  stats: { name: string; value: string }[];
  rewards: { count: string; kind: string }[];
  image: string; // URL in the chosen language; the store sets it (inLanguage)
  // images holds the URL per language with an image folder; '' or none
  // when missing: the card shows as text (A-11, 16.6).
  images?: Record<string, string>;
  // back is a two-sided card's back face; front, on a back face, its
  // front (ADR 023). Each face is a card of its own.
  back?: string;
  front?: string;
  // record: the text comes from the watched record's header, for a card
  // the app has no data for (RP-10, 10.3).
  record?: boolean;
}

// Footnote is a keyword box: its title, and its text, "" when the card
// prints the keyword only (Russian cards, 29.2).
export interface Footnote {
  title: string;
  text: string;
}

// CardText is a card's printed text in one language (29.2).
export interface CardText {
  effects: string[];
  footnotes: Footnote[];
}

// Kind is the deck family a card belongs to; it sets the blank card's
// colour and the card back.
// A room is printed landscape (14.13).
export type Kind = 'character' | 'treasure' | 'loot' | 'monster' | 'soul' | 'room';

// deckKinds are the engine's decks in Go's order (DeckKind, protocol
// Deck) as the board's piles; option keys name them so too: "ask.deck.loot".
export const deckKinds: readonly Kind[] = ['treasure', 'loot', 'monster', 'room'];

// kindOf is the deck family of a printed card type, as Go's table has it
// (kinds in cmd/cardgen/gen.go); cards.test.ts compares every type. A
// challenge's rule card is in no deck: undefined.
export function kindOf(type: string): Kind | undefined {
  if (type === 'Challenge Card') {
    return undefined;
  }
  if (type === 'Character Card') {
    return 'character';
  }
  if (type === 'Bonus Soul Card') {
    return 'soul';
  }
  if (type === 'Room Card') {
    return 'room';
  }
  if (type.includes('Treasure')) {
    return 'treasure';
  }
  if (/Monster|Boss|Event|Curse Card|Outside Card/.test(type)) {
    return 'monster';
  }
  return 'loot';
}

// pileOf is the kind of the discard pile a card of this printed type goes
// to (R-ZONE-06), as the engine's discard does. Characters and bonus souls
// have no deck, so no pile; nor do the monsters from outside the game: The
// Harbingers and a challenge's bosses leave the game again.
export function pileOf(type: string): Kind | undefined {
  const kind = kindOf(type);
  const none = kind === 'character' || kind === 'soul' || type === 'Outside Card' || type === 'Challenge Boss Card';
  return none ? undefined : kind;
}

// landscapeTypes are the card types printed landscape: rooms (14.13)
// and a challenge's boss and rule cards (14.25, ADR 028).
const landscapeTypes = ['Room Card', 'Challenge Boss Card', 'Challenge Card'];

// landscape: the card of this type is printed landscape; it is drawn
// so in every size, text cards too.
export function landscape(type: string): boolean {
  return landscapeTypes.includes(type);
}

// TextPart is plain text or an icon written as {Icon Name} in card text.
export type TextPart = { text: string } | { icon: string };

export function textParts(s: string): TextPart[] {
  const parts: TextPart[] = [];
  let rest = s;
  for (;;) {
    const open = rest.indexOf('{');
    const close = rest.indexOf('}', open);
    if (open < 0 || close < 0) {
      break;
    }
    if (open > 0) {
      parts.push({ text: rest.slice(0, open) });
    }
    parts.push({ icon: rest.slice(open + 1, close) });
    rest = rest.slice(close + 1);
  }
  if (rest !== '') {
    parts.push({ text: rest });
  }
  return parts;
}

// iconText is the short label of a text icon on a blank card.
export function iconText(icon: string): string {
  switch (icon) {
    case 'Tap Effect':
      return '↷';
    case 'Paid Effect':
      return '$';
    case 'Curse Effect':
      return 'Curse';
    default:
      return icon.replace(/ Effect$/, '');
  }
}

// inLanguage gives the card named, pictured and worded in lang, English
// if it has no name, image or text there (LO-06, 16.6, 29.2). The text
// falls back whole, never line by line; a card with no texts (a
// record's) keeps its own.
export function inLanguage<C extends CardInfo>(card: C, lang: string): C {
  const names = new Map(Object.entries(card.names ?? {}));
  const name = names.get(lang) ?? names.get('en') ?? card.name;
  const images = new Map(Object.entries(card.images ?? {}));
  const image = images.get(lang) ?? images.get('en') ?? card.image;
  const texts = new Map(Object.entries(card.texts ?? {}));
  const text = texts.get(lang) ?? texts.get('en') ?? card;
  const { effects, footnotes } = text;
  if (name === card.name && image === card.image && effects === card.effects && footnotes === card.footnotes) {
    return card;
  }
  return { ...card, name, image, effects, footnotes };
}

// translatorsOf credits who translated the card into lang (CD-06): none
// for English or a card with no name in lang.
export function translatorsOf(card: CardInfo, lang: string): string[] {
  if (lang === 'en' || !Object.keys(card.names ?? {}).includes(lang)) {
    return [];
  }
  return new Map(Object.entries(card.translators ?? {})).get(lang) ?? [];
}

// artistsOf credits who drew the card (CD-14, 20.24): the names Go
// picked for this face, none when the data has no public name.
export function artistsOf(card: CardInfo): string[] {
  return card.artists ?? [];
}

// cardName is a card's name in the chosen language; one the app has no
// data for goes by its ref.
export function cardName(cards: ReadonlyMap<string, CardInfo>, ref: string): string {
  return cards.get(ref)?.name ?? ref;
}

// unknownCard stands in for a ref the app has no data for.
export function unknownCard(ref: string): CardInfo {
  return { ref, set: '', type: '', name: ref, effects: [], footnotes: [], stats: [], rewards: [], image: '' };
}

// AbilityLine is one ability's words split like a line of card text:
// its cost icon, the cost, and what it does (15.24).
export interface AbilityLine {
  // icon: 'tap' for a ↷ ability, 'paid' for one with another cost.
  icon?: 'tap' | 'paid';
  cost?: string;
  effect: string;
}

// abilityLine splits "↷: Gain 3¢." or "Pay 5¢: Deal 1 damage." at the
// first colon. Words with no cost before a colon stay whole.
export function abilityLine(text: string): AbilityLine {
  const colon = text.indexOf(': ');
  if (colon < 0) {
    return { effect: text };
  }
  const cost = text.slice(0, colon).trim();
  const effect = text.slice(colon + 2).trim();
  if (cost === '↷' || cost === '{Tap Effect}') {
    return { icon: 'tap', effect };
  }
  return { icon: 'paid', cost, effect };
}
