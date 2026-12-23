// An ability's own words in the chosen language (29.11, ADR 021 9.16).
// The engine sends them in English, as its card scripts write them: the
// whole ability, a "choose one-" mode, or a roll's start or one result
// line. The client finds them in the card's English text and shows the
// same place of the card's text in the chosen language. Words with no
// such place stay English.
import type { CardInfo, CardText } from './cards';

// A die face printed in card text is its number in the engine's words.
const faceBases = [0x2776, 0x2780]; // ❶ and ➀

function faceDigits(s: string): string {
  return s.replace(/[\u2776-\u277b\u2780-\u2785]/g, (f) => {
    const c = f.charCodeAt(0);
    const base = faceBases.find((b) => c >= b && c < b + 6) ?? c;
    return String(c - base + 1);
  });
}

// normWords is the form two English texts are compared in: no icons but
// the stat names, no punctuation, lower case. "↷: Pay 1 HP." and
// "{Tap Effect}Pay 1{HP}." are equal.
export function normWords(s: string): string {
  return faceDigits(s.replace(/\{(HP|ATK|DC)\}/g, ' $1').replace(/\{[^}]*\}/g, ' ').replace(/↷/g, ' '))
    .toLowerCase()
    .replace(/[^a-z0-9¢+]+/g, ' ')
    .trim();
}

// shownWords is a line of card text as the engine writes its words:
// "↷: " for the ↷ icon, no other cost icon, stat names and numbers in
// words, one line.
export function shownWords(s: string): string {
  return faceDigits(
    s
      .replace(/\{Tap Effect\}\s*/g, '↷: ')
      .replace(/\{[^}]* Effect\}\s*/g, '')
      .replace(/\s*\{(HP|ATK|DC)\}/g, ' $1'),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

// pieces splits a line of card text where the engine may split it: at a
// line break, after a sentence, and after a dash that ends a lead-in
// ("Roll-", "Choose one-").
export function pieces(line: string): string[] {
  return line.split(/(?<=[.-])\s+|\n/).filter((p) => p.trim() !== '');
}

// A place is one run of a card's lines, or of one line's pieces: its
// English and its words in the other language.
interface Place {
  en: string; // normWords of the English
  words: string;
}

// places lists every run of whole lines, then every run of pieces of a
// line that splits into as many pieces in both languages.
function places(en: CardText, other: CardText): Place[] {
  const a = en.effects;
  const b = other.effects;
  if (a.length !== b.length) {
    return [];
  }
  const out: Place[] = [];
  const runs = (from: string[], to: string[]) => {
    for (let i = 0; i < from.length; i++) {
      for (let j = i + 1; j <= from.length; j++) {
        out.push({ en: normWords(from.slice(i, j).join(' ')), words: shownWords(to.slice(i, j).join(' ')) });
      }
    }
  };
  runs(a, b);
  a.forEach((line, i) => {
    const from = pieces(line);
    const to = pieces(b.at(i) ?? '');
    if (from.length > 1 && from.length === to.length) {
      runs(from, to);
    }
  });
  return out;
}

// likeness is how alike two normal forms are by their words: twice the
// longest common run of words over both lengths, from 0 to 1.
export function likeness(a: string, b: string): number {
  const x = a.split(' ');
  const y = b.split(' ');
  const row = new Array<number>(y.length + 1).fill(0);
  for (const w of x) {
    let diag = 0;
    for (let j = 0; j < y.length; j++) {
      const up = row.at(j + 1) ?? 0;
      row.splice(j + 1, 1, w === y.at(j) ? diag + 1 : Math.max(up, row.at(j) ?? 0));
      diag = up;
    }
  }
  return (2 * (row.at(-1) ?? 0)) / (x.length + y.length);
}

// alike is the least likeness that names the same place: the engine's
// words drop or reword a word or two ("the deck" for "the loot deck").
const alike = 0.85;

// ending gives the words the engine's last mark: a roll's start is
// "Roll." where the card prints "Roll-".
function ending(words: string, text: string): string {
  return text.trimEnd().endsWith('.') && words.endsWith('-') ? `${words.slice(0, -1)}.` : words;
}

let cards: ReadonlyMap<string, CardInfo> = new Map();
const found = new Map<string, string | null>();
const indexes = new Map<string, Map<string, string | null>>();

// setWordCards gives the cards whose texts the words are found in; the
// store and the rules website set them once the cards load.
export function setWordCards(list: ReadonlyMap<string, CardInfo>): void {
  cards = list;
  found.clear();
  indexes.clear();
}

function placesOf(card: CardInfo | undefined, lang: string): Place[] {
  const texts = new Map(Object.entries(card?.texts ?? {}));
  const en = texts.get('en');
  const other = texts.get(lang);
  return en && other ? places(en, other) : [];
}

// index maps each English place of every card to its words in lang;
// null where two cards word it differently.
function index(lang: string): Map<string, string | null> {
  let m = indexes.get(lang);
  if (!m) {
    m = new Map();
    for (const c of cards.values()) {
      for (const p of placesOf(c, lang)) {
        const had = m.get(p.en);
        m.set(p.en, had === undefined || had === p.words ? p.words : null);
      }
    }
    indexes.set(lang, m);
  }
  return m;
}

// inCard finds text in one card: the same words, else the most alike.
function inCard(n: string, card: CardInfo | undefined, lang: string): string | undefined {
  const list = placesOf(card, lang);
  const same = list.find((p) => p.en === n);
  if (same) {
    return same.words;
  }
  let best: Place | undefined;
  let score = alike;
  for (const p of list) {
    const s = likeness(n, p.en);
    if (s >= score) {
      best = p;
      score = s;
    }
  }
  return best?.words;
}

// wordsIn gives an ability's English words in lang, undefined when the
// card's text there has no such place. card is the ability's card when
// known, and then the only card looked in; without it only the same
// words on some card count, and only when every card words them alike.
export function wordsIn(text: string, lang: string, card?: string): string | undefined {
  if (lang === 'en' || text === '') {
    return undefined;
  }
  const key = `${lang}\u0000${card ?? ''}\u0000${text}`;
  const had = found.get(key);
  if (had !== undefined) {
    return had ?? undefined;
  }
  const n = normWords(text);
  // A known card is the only place: another card may print alike words
  // with another cost.
  const words = card ? inCard(n, cards.get(card), lang) : (index(lang).get(n) ?? undefined);
  const shown = words === undefined ? undefined : ending(words, text);
  found.set(key, shown ?? null);
  return shown;
}

// nothingHappens is the engine's words for a roll result its card
// prints no line for (view.go, rollResultText).
const nothingHappens = /^(\d): Nothing happens\.$/;

// abilityWordsIn gives an ability's words in lang: the card's place
// (wordsIn), the line of a result with none, else the English words.
// t is i18n's, passed in so this file needs no language files.
export function abilityWordsIn(text: string, lang: string, card: string | undefined, t: (key: 'event.nothing_happens', values: { n: number }) => string): string {
  const nothing = nothingHappens.exec(text);
  if (nothing) {
    return t('event.nothing_happens', { n: Number(nothing[1]) });
  }
  return wordsIn(text, lang, card) ?? text;
}
