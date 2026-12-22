// The language the tests run in: LOCALE (LOCALE=qps mise run screenshots),
// English without it. tr gives a line as that language shows it, so a
// test finds what the player reads (ADR 021); cardName does the same for
// a card's name (16.5).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CardInfo } from '../../frontend/src/cards';
import { unprintedWords } from '../../frontend/src/unprinted';
import { abilityWordsIn, setWordCards } from '../../frontend/src/words';
import { cardLanguagesOf, languageList, languageName, languageOfFile, localeOf, pseudoLocale, requiredForms, textOf, translate, type Entry, type Locale, type Text, type Values } from '../../frontend/src/locale';

const root = join(import.meta.dirname, '..', '..');
const dir = join(root, 'frontend', 'src', 'locales');
const english = textOf(JSON.parse(readFileSync(join(dir, 'en.json'), 'utf8')) as Record<string, Entry>);

// locale is the language every app page starts in.
export const locale = process.env.LOCALE || 'en';

const locales = new Map<string, Locale>([
  ['en', english],
  ['qps', pseudoLocale(english)],
]);
// A language with an interface file shows its lines (16.7): the tests
// read the same files the app does; a line one lacks stays English.
// Every file, not only LOCALE's: a page switched to Russian shows its
// lines in an English run too (trIn, 12.12).
for (const name of readdirSync(dir)) {
  const lang = languageOfFile(name);
  if (lang) {
    locales.set(lang, localeOf(JSON.parse(readFileSync(join(dir, name), 'utf8')) as Record<string, Text>));
  }
}

interface DataText {
  name?: string;
  effects?: string[];
  footnotes?: { title: string; text: string }[];
}

interface DataCard {
  id: string;
  version?: number;
  reprint?: boolean;
  text: Record<string, DataText | undefined>;
  back?: DataCard; // a two-sided card's other face (ADR 023)
}

// The fake bridge's cards are the Base Game's, Requiem's, the
// challenge cards and Four Souls+'s (fakeBridge.ts, 18.37); a later
// version's ref is id@N, as Go's, and a back face is a card of its own.
function dataCards(set: string): DataCard[] {
  return (JSON.parse(readFileSync(join(root, 'pkg', 'card_db', 'data', `${set}.json`), 'utf8')) as { cards: DataCard[] }).cards;
}
const b2 = { cards: dataCards('b2') };
const all = [...b2.cards, ...dataCards('r'), ...dataCards('challenge'), ...dataCards('fsp2')].filter((c) => !c.reprint).flatMap((c) => (c.back ? [c, c.back] : [c]));
const cards = new Map(all.map((c) => [c.version && c.version > 1 ? `${c.id}@${String(c.version)}` : c.id, c]));

// languageNames are the Settings choices of a development build, as
// i18n.ts lists them: English, each language file and each language the
// fake bridge's cards have names in (16.10), qps. extra adds card
// languages a test injects (?cardlang).
export function languageNames(...extra: string[]): string[] {
  const names = b2.cards.map((c) => ({ names: Object.fromEntries(Object.entries(c.text).flatMap(([l, t]) => (t?.name ? [[l, t.name]] : []))) }));
  const files = readdirSync(dir).flatMap((name) => languageOfFile(name) ?? []);
  return languageList(files, [...cardLanguagesOf(names), ...extra], true).map(languageName);
}

// cardName is the card ref's name in the tests' language: card_db's
// text.<LOCALE>.name, else English, as the store's inLanguage picks it.
// With LOCALE=ru the names are Russian, on screens partly English (16.5).
export function cardName(ref: string): string {
  const card = cards.get(ref);
  const name = card?.text[locale]?.name ?? card?.text.en?.name;
  if (name === undefined) {
    throw new Error(`no card ${ref} in b2.json, r.json or challenge.json`);
  }
  return name;
}

// textIn is a card's printed text in lang as the store picks it
// (inLanguage, 29.2): the whole text in lang when it has effects or
// keyword boxes, else English.
function textIn(ref: string, lang: string): DataText {
  const card = cards.get(ref);
  if (!card) {
    throw new Error(`no card ${ref} in b2.json, r.json, challenge.json or fsp2.json`);
  }
  const own = card.text[lang];
  return own?.effects?.length || own?.footnotes?.length ? own : (card.text.en ?? {});
}

// cardSentence is the first sentence of a card's effect line i in the
// tests' language, without its icons: text the zoom and text cards show.
export function cardSentence(ref: string, i: number): string {
  const line = textIn(ref, locale).effects?.at(i);
  if (line === undefined) {
    throw new Error(`${ref} has no effect ${String(i)}`);
  }
  return (line.replace(/\{[^}]*\}/g, '').split(/(?<=\.)\s|\n/)[0] ?? '').trim();
}

// keywordOf is a card's keyword box i in the tests' language: its word
// without the dashes, as the zoom shows it, and its text (29.13).
export function keywordOf(ref: string, i: number): { title: string; text: string } {
  const box = textIn(ref, locale).footnotes?.at(i);
  if (!box) {
    throw new Error(`${ref} has no keyword box ${String(i)}`);
  }
  return { title: box.title.replace(/^-+|-+$/g, '').trim(), text: box.text };
}

// The client finds an ability's English words in its card's texts
// (words.ts, 29.11); the tests give it the same texts, so they expect
// what the client shows in each language.
setWordCards(
  new Map(
    [...cards].map(([ref, c]) => {
      const texts = Object.fromEntries(
        Object.entries(c.text).flatMap(([lang, t]) => (t?.effects?.length || t?.footnotes?.length ? [[lang, { effects: t.effects ?? [], footnotes: t.footnotes ?? [] }]] : [])),
      );
      return [ref, { texts } as unknown as CardInfo];
    }),
  ),
);
const unprintedEnglish = unprintedWords((key) => trIn('en', key));

// abilityWordsOf is an ability's words, as the engine sends them in
// English, shown in lang: a line no card prints (unprinted.ts), else
// the same place of the card's text there, else the English.
export function abilityWordsOf(lang: string, text: string, card?: string): string {
  const own = unprintedEnglish.indexOf(text);
  if (own >= 0) {
    return unprintedWords((key) => trIn(lang, key)).at(own) ?? text;
  }
  return abilityWordsIn(text, lang, card, (key, values) => trIn(lang, key, values));
}

// abilityWords is abilityWordsOf in the tests' language.
export function abilityWords(text: string, card?: string): string {
  return abilityWordsOf(locale, text, card);
}

// tr is the line key in the tests' language.
export function tr(key: string, values?: Values): string {
  if (!english.has(key)) {
    throw new Error(`no line ${key} in en.json`);
  }
  return translate(locales, locale, key, values);
}

// trIn is the line key in another language: a page switched to it
// (languages.spec.ts, 16.4).
export function trIn(lang: string, key: string, values?: Values): string {
  if (!english.has(key)) {
    throw new Error(`no line ${key} in en.json`);
  }
  return translate(locales, lang, key, values);
}

// trRe is the line key in the tests' language as a pattern, to find it
// inside a longer text or with values a test can't know: given values
// fill their places, a place left out matches any text. A plural line
// with no n matches any of its forms. flags as for RegExp, e.g. 'i'.
export function trRe(key: string, values: Values = {}, flags = ''): RegExp {
  const text = locales.get(locale)?.get(key) ?? english.get(key);
  if (typeof text !== 'object' || 'n' in values) {
    return lineRe(tr(key, values), flags);
  }
  const given = new Map(Object.entries(values));
  // A file lacking a form the language needs shows English for it.
  const en = english.get(key);
  const lacks = requiredForms(locale).some((f) => !(f in text));
  const texts = [...Object.values(text), ...(lacks && typeof en === 'object' ? Object.values(en) : [])];
  const forms = [...new Set(texts)].map((f) =>
    lineRe(f.replace(/\{(\w+)\}/g, (all, name: string) => String(given.get(name) ?? all))).source,
  );
  return new RegExp(forms.map((f) => `(?:${f})`).join('|'), flags);
}

// lineRe is a line from tr as a pattern, as trRe: for a line built of
// lines, e.g. tr('stack.attack', { line: tr('stack.damage', { n: 2 }) }).
export function lineRe(line: string, flags = ''): RegExp {
  const escaped = line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped.replace(/\\\{\w+\\\}/g, '.*?'), flags);
}

// whole is a pattern that must match the whole text.
export function whole(re: RegExp): RegExp {
  return new RegExp(`^(?:${re.source})$`, re.flags);
}

// anyOf matches any of the patterns.
export function anyOf(...res: RegExp[]): RegExp {
  return new RegExp(res.map((r) => `(?:${r.source})`).join('|'));
}
