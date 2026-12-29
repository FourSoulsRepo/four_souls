// Each client shows the server's lines in its own language (16.4,
// LO-04): two players, one in the tests' language, one in another.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { abilityWordsOf, locale, trIn } from './locale';
import { fast } from './server';
import { shot } from './shot';
import { act, Ask, click, follow, Intent, otherPage, quiet, seen, settle } from './turn';
import { recordEach } from './feed';

// other is the second page's language: the test language when the
// tests run in English, else English.
const other = locale === 'qps' ? 'en' : 'qps';

// send sends an intent for the page's own seat, as its buttons would,
// and waits for the answer.
async function send(page: Page, intent: { kind: number; objects?: number[]; choice?: number }): Promise<void> {
  await act(page, () =>
    page.evaluate((i) => {
      const s = window.fourSouls.atTable();
      s.act({ ...i, player: s.lobby.table.you });
    }, intent),
  );
}

// useCharacter uses the ↷ of the page's own character.
async function useCharacter(page: Page): Promise<void> {
  const character = await page.evaluate(() => {
    const s = window.fourSouls.atTable();
    return s.game.view.players[s.lobby.table.you]?.character.id ?? 0;
  });
  await send(page, { kind: Intent.activate, objects: [character], choice: 0 });
}

// untilFree throws, passes and picks the first option until the active
// player is free to act on every page, and returns their page. settle
// can't: it finds the buttons by their words, in the tests' language.
async function untilFree(pages: Page[]): Promise<Page> {
  let active: Page | undefined;
  await follow(pages, 'no player became free to act', async (all) => {
    if (all.every((s) => quiet(s) && s.turn >= 1 && s.prompt.kind === Ask.priority && s.waiting === s.active)) {
      active = pages[all.findIndex((s) => s.active === s.you)];
      return true;
    }
    // Never a pass on an empty stack.
    const i = all.findIndex((s) => s.ready && s.waiting === s.you && (s.prompt.kind === Ask.throw || s.prompt.kind === Ask.choose || s.stack.length > 0));
    const [page, s] = [pages[i], all[i]];
    if (page && s) {
      await send(page, s.prompt.kind === Ask.throw ? { kind: Intent.throw } : s.prompt.kind === Ask.choose ? { kind: Intent.choose, choice: 0 } : { kind: Intent.pass });
    }
    return false;
  });
  if (!active) {
    throw new Error('no active page');
  }
  return active;
}

test('two players see the server in their own languages (16.4)', async ({ browser }) => {
  // Cain goes first with no first-player roll, whose prompt this test
  // reads (15.43).
  const pages = await startGame(browser, ['Lena', 'Mito'], { url: fast(), roll: false, bans: ['cain'] });
  const [first, second] = pages;
  if (!first || !second) {
    throw new Error('no pages');
  }
  // The second app picks the other language in its settings; it applies
  // at once (16.2).
  await second.evaluate(async (lang) => {
    const s = window.fourSouls.store.getState();
    await s.patchSettings({ language: lang });
  }, other);
  const langOf = (page: Page) => (page === second ? other : locale);

  // A prompt: the first-player roll names its roll, a server line, in
  // each page's language, for the roller and for the one who waits.
  const label = (page: Page) => trIn(langOf(page), 'event.first_player_roll');
  // The wait ends on the roll's banner; Eden's choice, if dealt, is made first.
  await settle(pages, click, (all) => all.every((s) => s.prompt.kind === Ask.throw));
  for (const page of pages) {
    const s = await seen(page);
    const hint = page.locator('.prompt-banner .prompt-hint');
    const want = s.waiting === s.you ? 'banner.throw_for' : 'banner.throw_for_other';
    await expect(hint).toHaveText(trIn(langOf(page), want, { label: label(page) }));
  }
  await shot(second, `languages-${other}-throw`);
  // Turn 1 starts with the active player free to act.
  const active = await untilFree(pages);
  const waiter = otherPage(pages, active);

  // A refusal: the player who waits for their turn can't play loot; the
  // card's zoom says why in that page's language.
  // A click asks why; the answer shows at the card, in that page's
  // language, and the zoom says it after (15.29).
  const id = await waiter.evaluate(() => {
    const s = window.fourSouls.atTable();
    return s.game.view.players[s.lobby.table.you]?.hand?.[0]?.id ?? 0;
  });
  const loot = waiter.locator(`.card[data-zone="obj-${String(id)}"]`);
  const notes = await recordEach(waiter, '.aim-why', (el) => el.textContent);
  await loot.click();
  await expect.poll(notes).toEqual([trIn(langOf(waiter), 'refuse.loot_your_turn')]);
  await waiter.mouse.move(1, 1);
  await loot.hover();
  await expect(waiter.getByTestId('card-zoom').locator('.card-zoom-why')).toHaveText(trIn(langOf(waiter), 'refuse.loot_your_turn'));
  await shot(waiter, `languages-${langOf(waiter)}-why`);
  await waiter.mouse.move(1, 1);

  // A history line from a server event: the active player uses their
  // character's ↷; once it resolves, each History names its words with
  // the server's label line in that page's language.
  await useCharacter(active);
  await untilFree(pages);
  const words = '↷: Play an additional loot card this turn.';
  for (const page of pages) {
    const lang = langOf(page);
    await page.getByRole('button', { name: trIn(lang, 'history.title'), exact: true }).click();
    const history = page.getByRole('complementary', { name: trIn(lang, 'history.title'), exact: true });
    // Every character prints these words alike (b2.json): the client finds
    // them without the card, in the page's language (29.11).
    await expect(history.locator('li').last()).toContainText(trIn(lang, 'event.words', { text: abilityWordsOf(lang, words) }));
    await shot(page, `languages-${lang}-history`);
  }
});

// An ability's words show as its card's line in the page's language
// (29.11): one page in Russian, one in the tests' language.
test("each player sees an ability's words in their card language (29.11)", async ({ browser }) => {
  const pages = await startGame(browser, ['Lena', 'Mito'], { url: fast() });
  const [first, second] = pages;
  if (!first || !second) {
    throw new Error('no pages');
  }
  await second.evaluate(async () => {
    const s = window.fourSouls.store.getState();
    await s.patchSettings({ language: 'ru' });
  });
  const langOf = (page: Page) => (page === second ? 'ru' : locale);
  const active = await untilFree(pages);
  // The active player uses their character's ↷; once it resolves, each
  // History names its words.
  await useCharacter(active);
  await untilFree(pages);
  // Every b2 character's first line in b2.json: text.en as the engine
  // writes it; text.ru.effects[0] with ↷ as the engine writes it.
  const words = (lang: string) => (lang === 'ru' ? '↷: Разыграй дополнительную карту добычи в этом ходу.' : '↷: Play an additional loot card this turn.');
  for (const page of pages) {
    const lang = langOf(page);
    await page.getByRole('button', { name: trIn(lang, 'history.title'), exact: true }).click();
    const history = page.getByRole('complementary', { name: trIn(lang, 'history.title'), exact: true });
    await expect(history.locator('li').last()).toContainText(trIn(lang, 'event.words', { text: words(lang) }));
    await shot(page, `languages-words-${lang}-history`);
  }
});
