import { afterEach, describe, expect, it } from 'vitest';
import en from './locales/en.json';
import { dateText, decimalText, language, languages, setCardLanguages, setLanguage, shownLanguage, t } from './i18n';

afterEach(() => {
  setCardLanguages([]);
  setLanguage('en');
});

describe('t', () => {
  it('reads en.json', () => {
    setLanguage('en');
    expect(t('settings.save')).toBe('Save');
  });

  it('switches at once, with no reload', () => {
    setLanguage('qps');
    expect(language()).toBe('qps');
    expect(t('settings.save')).toBe('[!! Šáṽé ~~ !!]');
    setLanguage('en');
    expect(t('settings.save')).toBe('Save');
  });

  // ru.json has every line now; the English fallback for a missing
  // line (LO-06) is tested on test tables in locale.test.ts.
  it('reads Russian', () => {
    setCardLanguages(['en', 'ru']);
    setLanguage('ru');
    expect(language()).toBe('ru');
    expect(t('settings.save')).toBe('Сохранить');
    expect(t('lobby.join')).toBe('Войти');
  });
});

// FR-109: the app's language, whatever the system's is. The expected
// texts are how each language writes a date and a number (CLDR); the
// clock's space differs between versions of its data.
describe('dates and numbers', () => {
  const at = new Date(2026, 10, 16, 15, 5).getTime();

  it.each([
    ['en', 'Nov 16, 2026, 3:05 PM', '12.5', '1024.0'],
    ['ru', '16 нояб. 2026 г., 15:05', '12,5', '1024,0'],
    // The test language is written as English.
    ['qps', 'Nov 16, 2026, 3:05 PM', '12.5', '1024.0'],
  ])('are in the language %s', (lang, date, decimal, large) => {
    setLanguage(lang);
    expect(dateText(at).replace(/\s/g, ' ')).toBe(date);
    expect(decimalText(12.5)).toBe(decimal);
    expect(decimalText(1024)).toBe(large);
  });

  it('gives no date for none', () => {
    expect(dateText(0)).toBe('');
  });
});

describe('languages', () => {
  // A language file adds its own choice, so a new one needs no change
  // here; the glossary folder and server-keys.json add none (16.7).
  it('lists English, the files, and qps in development', () => {
    setCardLanguages([]);
    expect(languages()[0]).toBe('en');
    expect(languages()).not.toContain('xx');
    expect(languages().at(-1)).toBe('qps');
    expect(languages()).not.toContain('glossary');
    expect(languages()).not.toContain('server-keys');
  });

  // A card-only language joins when the cards load (16.10); a setting
  // saved before that shows it then.
  it('adds the card languages; a saved one shows once they load', () => {
    setCardLanguages([]);
    setLanguage('xx');
    expect(language()).not.toBe('xx');
    expect(setCardLanguages(['en', 'ru', 'xx'])).toEqual(expect.arrayContaining(['en', 'ru', 'xx', 'qps']));
    expect(language()).toBe('xx');
    expect(t('settings.save')).toBe('Save');
  });

  it('a language this build lacks follows the OS, else English', () => {
    setCardLanguages(['ru']);
    expect(['en', 'ru']).toContain(shownLanguage('xx'));
  });
});

describe('en.json', () => {
  it('has a text and a note for every key, sorted by key', () => {
    const keys = Object.keys(en);
    expect(keys).toEqual([...keys].sort());
    for (const [key, entry] of Object.entries(en)) {
      expect(key).toMatch(/^[a-z0-9_]+\.[a-z0-9_.]+$/);
      expect(entry.note, key).not.toBe('');
      expect(entry.text, key).not.toBe('');
    }
  });
});

// Every key in en.json is used, and every key used is there (ADR 021,
// 10). Frontend code passes keys to t() as string literals (8.4); the
// server's keys are listed in locales/server-keys.json (16.4). The code
// is the app's and the rules website's, site/ (ADR 026, 9).
describe('en.json keys', () => {
  const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '../site/**/*.{ts,tsx}', '!../**/*.test.ts', '!./i18n.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const serverFiles = import.meta.glob<unknown>('./locales/server-keys.json', { import: 'default', eager: true });
  const server = Object.values(serverFiles).flatMap((f) => (Array.isArray(f) ? f.map(String) : Object.keys(f ?? {})));
  const used = new Set<string>();
  const computed: string[] = [];
  for (const [file, text] of Object.entries(sources)) {
    for (const [, arg = ''] of text.matchAll(/\bt\(\s*([^)\s,]*)/g)) {
      // "t()" with nothing in it is a comment that names t.
      if (arg === '') continue;
      const literal = /^'([^']+)'$/.exec(arg);
      if (literal?.[1]) {
        used.add(literal[1]);
      } else {
        computed.push(`${file}: t(${arg}`);
      }
    }
  }

  it('reads the app and the rules website', () => {
    const files = Object.keys(sources);
    expect(files).toContain('./App.tsx');
    expect(files).toContain('../site/Site.tsx');
  });

  it('passes every key as a string literal', () => {
    expect(computed).toEqual([]);
  });

  it('has every key the code uses', () => {
    expect([...used].filter((k) => !Object.hasOwn(en, k))).toEqual([]);
  });

  it('uses every key it has', () => {
    const all = new Set([...used, ...server]);
    expect(Object.keys(en).filter((k) => !all.has(k))).toEqual([]);
  });
});

// A card line names its printed number as it reads now (32.11,
// 32.13). With the printed number it reads as the line before it,
// which match records from 0.7.0 and older still show.
describe('card lines with a number', () => {
  it('read as before with the printed number', () => {
    setLanguage('en');
    const pairs: [string, string][] = [
      [t('ask.deal_n_damage_to', { n: 1 }), t('ask.deal_1_damage_to')],
      [t('card.devil_deal.loot_n', { loot: 2, damage: 1 }), t('card.devil_deal.loot')],
      [t('card.devil_deal.search_n', { n: 2 }), t('card.devil_deal.search')],
      [t('card.gimpy.atk_n', { n: 2 }), t('card.gimpy.atk')],
      [t('card.gimpy.cents_n', { n: 2 }), t('card.gimpy.cents')],
      [t('card.gimpy.loot_n', { n: 1 }), t('card.gimpy.loot')],
      [t('card.greedling.who_loses_n', { n: 7 }), t('card.greedling.who_loses_7')],
      [t('card.hand_me_downs.loot_n_if_you_do', { n: 1 }), t('card.hand_me_downs.loot_1_if_you_do')],
      [t('card.holy_greedling.gain_n', { n: 3 }), t('card.holy_greedling.gain_3')],
      [t('card.isaac_fsp2.this_deals_n_damage_to', { n: 1 }), t('card.isaac_fsp2.this_deals_1_damage_to')],
      [t('card.keepers_bargain.gain_n_they_gain_n', { n: 1 }), t('card.keepers_bargain.gain_1_they_gain_1')],
      [t('card.lodestone.which_monster_gains_n_dc', { n: -1 }), t('card.lodestone.which_monster_gains_1_dc')],
      [t('card.moms_box.loot_n_then_discard_a', { n: 1 }), t('card.moms_box.loot_1_then_discard_a')],
      [t('card.moms_razor.deal_n_damage_to_them', { n: 1 }), t('card.moms_razor.deal_1_damage_to_them')],
      [t('card.phd.plus_n', { n: 1 }), t('ask.plus_one')],
      [t('card.phd.minus_n', { n: 1 }), t('ask.minus_one')],
      [t('card.planetarium.gain_n_treasure', { n: 1 }), t('card.planetarium.gain_1_treasure')],
      [t('card.red_ghost.which_player_takes_n_damage', { n: 1 }), t('card.red_ghost.which_player_takes_1_damage')],
      [t('card.sacred_heart.change_the_n_to_a', { roll: 1, n: 6 }), t('card.sacred_heart.change_the_1_to_a')],
      [t('card.sleight_of_hand.look_at_the_top_n', { n: 5 }), t('card.sleight_of_hand.look_at_the_top_5')],
      [t('card.spelunker_hat.look_at_the_top_n', { n: 3 }), t('card.spelunker_hat.look_at_the_top_3')],
      [t('card.the_mirror.pay_hp_down_to_n', { n: 1 }), t('card.the_mirror.pay_hp_down_to_1')],
      [t('card.the_missing_page.force_a_reroll_of_n', { n: 5 }), t('card.the_missing_page.force_a_reroll_of_the')],
    ];
    for (const [now, before] of pairs) {
      expect(now).toBe(before);
    }
  });

  it('reads a marked number', () => {
    setLanguage('en');
    expect(t('card.greedling.who_loses_n', { n: 6 })).toBe('Who loses 6¢?');
    expect(t('card.spelunker_hat.look_at_the_top_n', { n: 1 })).toBe('Look at the top 1 card of which deck?');
    expect(t('card.lodestone.which_monster_gains_n_dc', { n: -2 })).toBe('Which monster gains -2 DC?');
  });
});
