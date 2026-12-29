// t() and the language files (ADR 021). Every file in locales/ named by
// a language code is a language; adding a language is adding a file.
// The store sets the language from the settings (setLanguage).
import en from './locales/en.json';
import { languageList, languageOfFile, localeOf, msgValues, pseudoLocale, resolveLanguage, testLanguage, textOf, translate, type Locale, type Msg, type Text, type Values } from './locale';
import { abilityWordsIn } from './words';
import { unprintedWords } from './unprinted';

// Key is a line of en.json, so a typo fails tsc.
export type Key = keyof typeof en;

const english = textOf(en);
const files = import.meta.glob<Record<string, Text>>(['./locales/*.json', '!./locales/server-keys.json'], { eager: true, import: 'default' });

const locales = new Map<string, Locale>([['en', english]]);
for (const [path, table] of Object.entries(files)) {
  // The pattern skips the glossary, a folder (16.7), and the server keys
  // (16.4), which must not ship (FR-32). A language is a code.
  const lang = languageOfFile(path.split('/').pop() ?? '');
  if (lang) {
    locales.set(lang, localeOf(table));
  }
}
// The test language exists with the test hooks only (ADR 021, 12; ADR 044).
if (__TEST_HOOKS__) {
  locales.set(testLanguage, pseudoLocale(english));
}

const fileLanguages = [...locales.keys()].filter((l) => l !== testLanguage);
let list = languageList(fileLanguages, [], __TEST_HOOKS__);

// languages are the choices in Settings, English first: the language
// files, then the card languages once the cards load (16.10).
export function languages(): readonly string[] {
  return list;
}

function osLanguage(): string {
  return typeof navigator === 'undefined' ? 'en' : navigator.language;
}

// shownLanguage is the language a saved setting shows: '' or one this
// build lacks follows the OS, else English.
export function shownLanguage(saved: string): string {
  return resolveLanguage(saved, list, osLanguage());
}

let saved = '';
let current = shownLanguage(saved);

// setLanguage switches every later t() to the saved setting's language.
export function setLanguage(setting: string): void {
  saved = setting;
  current = shownLanguage(saved);
}

// setCardLanguages adds the languages the cards have names in; the
// saved setting may name one, so it is resolved again. It gives the new
// list for Settings.
export function setCardLanguages(langs: readonly string[]): readonly string[] {
  list = languageList(fileLanguages, langs, __TEST_HOOKS__);
  current = shownLanguage(saved);
  return list;
}

// language is the language t() uses now.
export function language(): string {
  return current;
}

// written is the language Intl writes in: the app's, never the system's; one
// Intl does not know, as the test language, is written as English.
const written = () => [current, 'en'];

// dateText is a time (Unix ms) as a date with hours and minutes, in the
// app's language (FR-109); '' for none.
export function dateText(ms: number): string {
  return ms > 0 ? new Intl.DateTimeFormat(written(), { dateStyle: 'medium', timeStyle: 'short' }).format(ms) : '';
}

// decimalText is a number with one decimal, in the app's language: 12.5
// or 12,5.
export function decimalText(n: number): string {
  return new Intl.NumberFormat(written(), { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false }).format(n);
}

// wordKeys are the server lines whose text is an ability's own words.
const wordKeys = new Set(['event.words', 'ask.words', 'ask.ability']);

// say gives a line the server sent (ADR 021, 9): its key in the chosen
// language, with its cards and players named by names. No line is ''.
// An ability's words are shown in that language too (abilityWords); card
// is their card when the caller knows it, else the line's own card.
export function say(m: Msg | undefined, names: { card: (ref: string) => string; player: (p: number) => string }, card?: string): string {
  if (!m?.key) {
    return '';
  }
  if (__TEST_HOOKS__ && !english.has(m.key)) {
    console.warn(`no English line for ${m.key}`);
  }
  const values = msgValues(m, names);
  const text = m.args?.text;
  if (wordKeys.has(m.key) && typeof text === 'string') {
    const own = m.args?.card;
    values.text = abilityWords(text, card ?? (typeof own === 'object' && 'card' in own ? own.card : undefined));
  }
  return translate(locales, current, m.key, values);
}

// abilityWords gives an ability's words, as the engine sends them in
// English, in the chosen language: the same place of its card's text
// there (29.11). card is the ability's card when known. English when the
// card has no text in that language or no such place.
export function abilityWords(text: string, card?: string): string {
  const own = unprintedEnglish.indexOf(text);
  return own >= 0 ? (unprintedWords(t).at(own) ?? text) : abilityWordsIn(text, current, card, t);
}

// unprintedEnglish are the English of the words no card prints, in the
// order unprintedWords gives them (unprinted.ts).
const unprintedEnglish = unprintedWords((key) => {
  const text = english.get(key);
  return typeof text === 'string' ? text : '';
});

// t gives a line in the chosen language, then English, then the key.
// Pass the key as a string literal, so checks can find it.
export function t(key: Key, values?: Values): string {
  if (__TEST_HOOKS__ && !english.has(key)) {
    console.warn(`no English line for ${key}`);
  }
  return translate(locales, current, key, values);
}
