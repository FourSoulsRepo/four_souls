// The rules website (12.2, ADR 026): the page mise run site builds, served
// by vite preview (playwright.config.ts). A check link shows the
// engine's answer with its rule; the rule link opens the rules text.
// Its lines are English: the site picks its language from the link,
// and a built page has no qps (LOCALE runs keep English here).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { decodeDraft, encodeDraft } from '../../frontend/site/draft/link';
import type { Engine } from '../../frontend/site/engine';
import type { Draft } from '../../frontend/site/draft/model';
import { buildPayload } from '../../frontend/site/draft/payload';
import { compact, encodePayload, maxLinkData } from '../../frontend/site/link';
import { decodeStackData, encodeStackData, type StackData } from '../../frontend/site/stackLink';
import { expect, test } from './fixtures';
import { sitePort } from './ports';
import { shot, shotOf } from './shot';
import { trIn } from './locale';

const root = join(import.meta.dirname, '..', '..');
const built = (() => {
  try {
    readFileSync(join(root, 'frontend', 'dist-site', 'index.html'));
    return true;
  } catch {
    return false;
  }
})();
const site = `http://127.0.0.1:${String(sitePort)}/four_souls/`;

const en = (key: string, values?: Record<string, string | number>) => trIn('en', key, values);

// checkLink is the site's link to a payload of internal/website/testdata.
async function checkLink(name: string): Promise<string> {
  const payload = readFileSync(join(root, 'internal', 'website', 'testdata', name), 'utf8');
  return `${site}#/en/check/${await encodePayload(compact(payload))}`;
}

async function expectRefusal(page: Page): Promise<void> {
  const answer = page.locator('.answer');
  await expect(answer.getByRole('heading', { name: en('site.check.refused') })).toBeVisible();
  await expect(answer).toContainText(en('refuse.loot_your_turn'));
  await expect(answer.getByRole('link', { name: 'R-CARD-08' })).toBeVisible();
  await expect(answer).toContainText(en('site.check.matches'));
}

test.skip(!built, 'the rules website is not built: run mise run site (mise run e2e does)');

test('a check link shows the refusal; its rule link opens the rule', async ({ page }) => {
  await page.goto(await checkLink('loot-needs-a-loot-play.json'));
  await expectRefusal(page);
  await expect(page.locator('.site-footer')).toContainText('fan-made');
  await shot(page, 'site-check');

  await page.locator('.answer').getByRole('link', { name: 'R-CARD-08' }).click();
  await expect(page).toHaveURL(/#\/en\/rules\/R-CARD-08$/);
  const rule = page.locator('#rule-R-CARD-08');
  await expect(rule).toHaveAttribute('aria-current', 'true');
  await expect(rule).toBeInViewport();
  await expect(rule).toContainText('Playing a loot card needs priority');
  await shot(page, 'site-rules');
});

// The examples stay put while the engine loads: the loading line above
// them went away when it was ready, and a click on an example then
// missed it (19.119). The engine is held back so it surely loads late.
test('the examples never move when the engine is ready (19.119)', async ({ page }) => {
  await page.route('**/site.wasm.gz', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.addInitScript(() => {
    const w = window as unknown as { ys: number[] };
    w.ys = [];
    const frame = () => {
      const b = document.querySelector('.examples button');
      if (b) {
        const y = b.getBoundingClientRect().y;
        if (w.ys.at(-1) !== y) {
          w.ys.push(y);
        }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await page.goto(`${site}#/en/check`);
  await expect(page.locator('.loading')).toBeVisible();
  await expect(page.locator('.version')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  expect(await page.evaluate(() => (window as unknown as { ys: number[] }).ys)).toHaveLength(1);
});

test('a copied link opens the same situation, on a phone too', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${site}#/en/check`);
  await page.getByRole('button', { name: 'Can a non-active player play loot' }).click();
  await expectRefusal(page);
  await page.getByRole('button', { name: en('site.check.copy_link') }).click();
  const link = await page.getByRole('textbox', { name: en('site.check.link') }).inputValue();
  expect(link).toMatch(/#\/en\/check\/[A-Za-z0-9_-]+$/);
  await expect(page.getByRole('status')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'site-check-phone');

  const other = await context.newPage();
  await other.goto(link);
  await expectRefusal(other);

  await other.getByRole('button', { name: 'Does the active player gain 1 cent' }).click();
  await expect(other.locator('.answer').getByRole('heading', { name: en('site.check.allowed') })).toBeVisible();
  await expect(other.locator('.answer')).toContainText(en('site.check.matches'));

  await other.getByRole('link', { name: en('site.nav.rules'), exact: true }).click();
  await expect(other.getByRole('heading', { name: en('site.rules.title'), level: 1 })).toBeVisible();
  expect(await other.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(other, 'site-rules-phone');
});

// Card thumbnails (ADR 038, 26.3): the footer says whether the build has
// them. TAGS=cardimages mise run e2e builds the site with them; then a
// card's event shows its thumbnail. A plain run's has none and shows no
// picture.
test('the footer says whether cards have images; an event shows its thumbnail', async ({ page }) => {
  await page.goto(await checkLink('penny-gives-a-cent.json'));
  await expect(page.locator('.answer').getByRole('heading', { name: en('site.check.allowed') })).toBeVisible();
  const footer = page.locator('.site-footer .images');
  const images = (process.env.TAGS ?? '').split(' ').includes('cardimages');
  await expect(footer, 'the footer says what TAGS built').toHaveText(images ? en('site.footer.images') : en('site.footer.no_images'));
  await page.locator('.events summary').click();
  const thumbs = page.locator('.event-thumb');
  if (!images) {
    await expect(page.locator('.events li').first()).toBeVisible();
    await expect(thumbs).toHaveCount(0);
    return;
  }
  // A Penny! is a b2 card, and b2 has thumbnails.
  await expect(thumbs.first()).toBeVisible();
  await expect.poll(() => thumbs.first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await shot(page, 'site-thumbs');
});

// draftOf reads the wizard's draft from the page's address (ADR 038, 6).
async function draftOf(page: Page): Promise<Draft> {
  const m = /#\/en\/build\/[a-z]+(?:\/([A-Za-z0-9_-]+))?$/.exec(page.url());
  expect(m, page.url()).not.toBeNull();
  return decodeDraft(m?.[1] ?? '');
}

// The situation constructor (26.4, ADR 038): a step back keeps every
// later answer, each step is its own address, and a reload keeps all.
// The seats' characters come in the link; the Characters step has its
// own test below.
test('the wizard keeps seat 4 when the players go 4, 3, 4; a reload keeps every answer', async ({ page }) => {
  const players = (n: number) => page.getByRole('radio', { name: en('site.build.players.option', { n }) });
  const crumbs = page.getByRole('navigation', { name: en('site.build.steps') });
  const next = page.getByRole('button', { name: en('site.build.next') });
  const back = page.getByRole('button', { name: en('site.build.back') });
  const heading = (key: string) => page.getByRole('heading', { name: en(key), level: 2 });

  // The menu opens an empty wizard: only Players is open.
  await page.goto(`${site}#/en/check`);
  await page.getByRole('link', { name: en('site.nav.build') }).click();
  await expect(page).toHaveURL(/#\/en\/build\/players$/);
  await expect(heading('site.build.step.players')).toBeVisible();
  await expect(crumbs.getByRole('listitem')).toHaveCount(8);
  await expect(crumbs.getByRole('link')).toHaveCount(1);
  await expect(next).toBeDisabled();
  await expect(back).toBeDisabled();

  const seats = [{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }, { character: 'judas' }];
  await page.goto(`${site}#/en/build/players/${await encodeDraft({ seats })}`);
  await players(4).check();
  // Every seat has a character, so every step opens (ADR 038, 9.4).
  await expect(crumbs.getByRole('link')).toHaveCount(8);
  await expect(crumbs.getByRole('link', { name: en('site.build.step.players'), exact: true })).toHaveAttribute('aria-current', 'step');
  await expect.poll(async () => (await draftOf(page)).players).toBe(4);
  await shot(page, 'site-build');

  await next.click();
  await expect(page).toHaveURL(/#\/en\/build\/characters\//);
  await expect(heading('site.build.step.characters')).toBeVisible();
  await expect(page.getByRole('heading', { name: en('site.build.seat', { n: 4 }), level: 3 })).toBeVisible();
  await back.click();
  await expect(heading('site.build.step.players')).toBeVisible();
  await expect(players(4)).toBeChecked();

  await players(3).check();
  await expect.poll(async () => (await draftOf(page)).players).toBe(3);
  expect((await draftOf(page)).seats?.[3]).toEqual({ character: 'judas' });

  // The browser's back button: each step is its own address.
  await next.click();
  await expect(heading('site.build.step.characters')).toBeVisible();
  await page.goBack();
  await expect(heading('site.build.step.players')).toBeVisible();
  await expect(players(3)).toBeChecked();

  await players(4).check();
  await expect.poll(async () => (await draftOf(page)).players).toBe(4);
  expect(await draftOf(page)).toEqual({ players: 4, seats });
  // Seat 4 kept its character: the steps after Characters stay open.
  await expect(crumbs.getByRole('link', { name: en('site.build.step.stage') })).toBeVisible();

  await page.reload();
  await expect(players(4)).toBeChecked();
  await expect(crumbs.getByRole('link')).toHaveCount(8);
  expect(await draftOf(page)).toEqual({ players: 4, seats });

  // A reload on a later step keeps the draft too.
  await next.click();
  await expect(heading('site.build.step.characters')).toBeVisible();
  await page.reload();
  await expect(heading('site.build.step.characters')).toBeVisible();
  expect(await draftOf(page)).toEqual({ players: 4, seats });
});

test('the wizard fits a phone; a step whose needs are not met stays closed', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${site}#/en/build/stage`);
  await expect(page.getByRole('heading', { name: en('site.build.step.stage'), level: 2 })).toBeVisible();
  await expect(page.getByText(en('site.build.closed'))).toBeVisible();
  await page.goto(`${site}#/en/build/players`);
  await page.getByRole('radio', { name: en('site.build.players.option', { n: 2 }) }).check();
  await expect(page.getByRole('navigation', { name: en('site.build.steps') }).getByRole('link')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'site-build-phone');
});

// The Characters step (26.5, ADR 038 items 8.2 and 10): a character per
// seat from the card picker, never one twice; its starting item comes
// in as an eternal item. The engine accepts the payload the draft makes.
// The picker shows thumbnails or text cards, so this runs on both builds.
test('three characters make a payload the engine accepts; a removed starting item stays out', async ({ page }) => {
  const crumbs = page.getByRole('navigation', { name: en('site.build.steps') });
  const picker = (n: number) => page.getByRole('region', { name: en('site.build.characters.picker', { n }) });
  const seat = (n: number) => page.locator('.seat').nth(n - 1);

  await page.goto(`${site}#/en/build/players`);
  await page.getByRole('radio', { name: en('site.build.players.option', { n: 3 }) }).check();
  await page.getByRole('button', { name: en('site.build.next') }).click();
  await expect(page.getByRole('heading', { name: en('site.build.step.characters'), level: 2 })).toBeVisible();
  await expect(crumbs.getByRole('link')).toHaveCount(2);

  // Seat 1's picker is open first; a card is a thumbnail or a text card.
  const isaac = picker(1).getByRole('button', { name: 'Isaac', exact: true });
  await expect(isaac).toBeVisible();
  const images = (await page.locator('.site-footer .images').textContent()) === en('site.footer.images');
  await expect(isaac.locator(images ? 'img' : '.text-card')).toBeVisible();
  // Only the constructor's set: The Keeper is a g2 character.
  await expect(picker(1).getByRole('button', { name: 'The Keeper' })).toHaveCount(0);
  await picker(1).getByRole('searchbox', { name: en('site.build.picker.search') }).fill('isa');
  await expect(picker(1).getByRole('button')).toHaveCount(1);
  await isaac.click();

  // Seat 2's picker opens next; Isaac sits at seat 1 already.
  await expect(picker(2).getByRole('button', { name: 'Isaac', exact: true })).toBeDisabled();
  await shot(page, 'site-build-characters');
  await picker(2).getByRole('button', { name: 'Maggy', exact: true }).click();
  await picker(3).getByRole('button', { name: 'Cain', exact: true }).click();
  await expect(crumbs.getByRole('link')).toHaveCount(8);

  // Starting items from card_db (b2.json "related"): Isaac's is The D6,
  // Maggy's Yum Heart, Cain's Sleight Of Hand; each is eternal.
  for (const [n, item] of [
    [1, 'The D6'],
    [2, 'Yum Heart'],
    [3, 'Sleight Of Hand'],
  ] as const) {
    const items = page.getByRole('list', { name: en('site.build.items.title', { n }) });
    await expect(items.getByRole('listitem')).toHaveText([`${item}${en('site.build.items.eternal')}${en('site.build.items.remove_short')}`]);
  }
  await expect
    .poll(async () => (await draftOf(page)).seats)
    .toEqual([
      { character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] },
      { character: 'maggy', items: ['yum_heart'], eternal: ['yum_heart'] },
      { character: 'cain', items: ['sleight_of_hand'], eternal: ['sleight_of_hand'] },
    ]);

  // The engine builds the table from the payload and has those items.
  const payload = {
    ...buildPayload(await draftOf(page)),
    action: { kind: 'end_turn' },
    expect: {
      allowed: true,
      after: [
        { player: 0, items: ['the_d6'] },
        { player: 1, items: ['yum_heart'] },
        { player: 2, items: ['sleight_of_hand'] },
      ],
    },
  };
  const answer = await page.evaluate((p) => {
    const engine = (globalThis as unknown as { fourSouls: Engine }).fourSouls;
    return JSON.parse(engine.check(p)) as { error?: string; matches?: boolean; mismatch?: string[] };
  }, JSON.stringify(payload));
  expect(answer.error).toBeUndefined();
  expect(answer.mismatch).toBeUndefined();
  expect(answer.matches).toBe(true);

  // A removed starting item stays out, after a reload too.
  await seat(2).getByRole('button', { name: en('site.build.items.remove', { card: 'Yum Heart' }) }).click();
  await expect(page.getByRole('list', { name: en('site.build.items.title', { n: 2 }) })).toHaveCount(0);
  await expect.poll(async () => (await draftOf(page)).seats?.[1]).toEqual({ character: 'maggy' });
  await page.reload();
  await expect(seat(2)).toContainText('Maggy');
  await expect(page.getByRole('list', { name: en('site.build.items.title', { n: 1 }) })).toBeVisible();
  await expect(page.getByRole('list', { name: en('site.build.items.title', { n: 2 }) })).toHaveCount(0);
  expect(buildPayload(await draftOf(page)).setup.players?.[1]).toEqual({ character: 'maggy' });

  // Change seat 1's character: The D6 goes out with Isaac; Eve's The
  // Curse (b2.json "related") comes in.
  await seat(1).getByRole('button', { name: en('site.build.characters.change') }).click();
  await picker(1).getByRole('button', { name: 'Eve', exact: true }).click();
  await expect.poll(async () => (await draftOf(page)).seats?.[0]).toEqual({ character: 'eve', items: ['the_curse'], eternal: ['the_curse'] });
});

// Russian card text on the site (29.2): a text card in the picker shows
// Isaac's Russian line, b2.json's isaac text.ru effects (29.1). With
// card images built in, the picker shows thumbnails, not text.
test('with Russian in the link, a text card in the picker shows its Russian text', async ({ page }) => {
  const ru = (key: string, values?: Record<string, string | number>) => trIn('ru', key, values);
  await page.goto(`${site}#/ru/build/players`);
  await page.getByRole('radio', { name: ru('site.build.players.option', { n: 2 }) }).check();
  await page.getByRole('button', { name: ru('site.build.next') }).click();
  const isaac = page.getByRole('region', { name: ru('site.build.characters.picker', { n: 1 }) }).getByRole('button', { name: 'Исаак', exact: true });
  await expect(isaac).toBeVisible();
  // The build decides, not the deal: CI's site has no images, so it runs there.
  // eslint-disable-next-line no-restricted-syntax -- the page says which build it is
  test.skip((await page.locator('.site-footer .images').textContent()) === ru('site.footer.images'), 'the site has card images: no text cards');
  await expect(isaac.locator('.text-card')).toContainText('Разыграй дополнительную карту добычи в этом ходу.');
});

test('the characters step fits a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${site}#/en/build/characters/${await encodeDraft({ players: 2, seats: [{ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] }] })}`);
  const picker = page.getByRole('region', { name: en('site.build.characters.picker', { n: 2 }) });
  await expect(picker.getByRole('button', { name: 'Maggy', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.evaluate(() => {
    document.querySelectorAll('.seat')[1]?.scrollIntoView();
  });
  await shot(page, 'site-build-characters-phone');
});

// startsWith matches an accessible name that begins with a text: a
// window's choice also holds its explanation.
const startsWith = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

interface CheckAnswer {
  error?: string;
  matches?: boolean;
  mismatch?: string[];
}

// checkIn runs fourSouls.check on a payload in the page.
async function checkIn(page: Page, payload: unknown): Promise<CheckAnswer> {
  return page.evaluate((p) => {
    const engine = (globalThis as unknown as { fourSouls: Engine }).fourSouls;
    return JSON.parse(engine.check(p)) as CheckAnswer;
  }, JSON.stringify(payload));
}

// The Stage step (26.6, ADR 038 item 8.3): the active player and the
// turn's window. Each window's payload is the wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md
// Windows table's row, and the engine accepts it. The expected answers
// come from that table and the rules it names.
test('each window of the Stage step makes its Windows table payload; the engine accepts it', async ({ page }) => {
  const seats = [{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }];
  const radio = (key: string, values?: Record<string, string | number>) => page.getByRole('radio', { name: startsWith(en(key, values)) });
  const phase = (p: string) => radio(`site.build.stage.phase.${p}`);
  const declared = (x: string) => radio(`site.build.stage.declared.${x}`);
  const count = (key: string) => page.getByLabel(en(`site.build.stage.counts.${key}`));
  const crumbs = page.getByRole('navigation', { name: en('site.build.steps') });
  const setup = async () => {
    const s = buildPayload(await draftOf(page)).setup;
    delete s.players;
    return s;
  };
  // pass is a seat's pass in the window, with what to expect.
  const pass = async (expectation: Record<string, unknown>, player = 1) => {
    const payload = { ...buildPayload(await draftOf(page)), action: { player, kind: 'pass' }, expect: expectation };
    const answer = await checkIn(page, payload);
    expect(answer.error, JSON.stringify(payload)).toBeUndefined();
    expect(answer.mismatch, JSON.stringify(payload)).toBeUndefined();
    expect(answer.matches).toBe(true);
  };

  await page.goto(`${site}#/en/build/stage/${await encodeDraft({ players: 3, seats })}`);
  await expect(page.getByRole('heading', { name: en('site.build.step.stage'), level: 2 })).toBeVisible();
  // The defaults: Player 1 has the turn, in the open action phase.
  await expect(radio('site.build.stage.active.option', { n: 1, character: 'Isaac' })).toBeChecked();
  await expect(phase('action')).toBeChecked();
  await expect(declared('none')).toBeChecked();
  await expect(count('attacks')).toHaveValue('1');
  expect(await setup()).toEqual({});

  await radio('site.build.stage.active.option', { n: 2, character: 'Maggy' }).check();
  await expect.poll(setup).toEqual({ active: 1 });

  // start: no loot play, attack or purchase yet (R-TURN-02, R-TURN-03);
  // they are no answer there, and nothing is declared.
  await phase('start').check();
  await expect.poll(setup).toEqual({ active: 1, phase: 'start' });
  await expect(declared('attack')).toBeDisabled();
  await expect(count('attacks')).toBeDisabled();
  await pass({ allowed: true, active: 1, loot_plays: 0, attacks: 0 });

  // loot: the active player looted 1 (R-TURN-04); none yet.
  await phase('loot').check();
  await expect.poll(setup).toEqual({ active: 1, phase: 'loot' });
  await pass({ allowed: true, active: 1, loot_plays: 0, attacks: 0 });

  // action, the default, left out: the active player can't pass
  // (R-TURN-09). Counts other than 1 go in.
  await phase('action').check();
  await count('loot_plays').selectOption('2');
  await count('attacks').selectOption('0');
  await count('purchases').selectOption('3');
  await expect.poll(setup).toEqual({ active: 1, loot_plays: 2, attacks: 0, purchases: 3 });
  await pass({ allowed: false, rule: 'R-TURN-09', active: 1, loot_plays: 2, attacks: 0 });
  await page.evaluate(() => {
    document.querySelector('.choice.windows')?.scrollIntoView();
  });
  await shot(page, 'site-build-stage');

  // end: the counts as in the action phase (R-TURN-10).
  await phase('end').check();
  await expect.poll(setup).toEqual({ active: 1, phase: 'end', loot_plays: 2, attacks: 0, purchases: 3 });
  await expect(declared('attack')).toBeDisabled();
  await pass({ allowed: true, active: 1, loot_plays: 2, attacks: 0 });

  // declared attack needs an attack left (R-TURN-07): off at 0.
  await phase('action').check();
  await expect(declared('attack')).toBeDisabled();
  await count('attacks').selectOption('2');
  await declared('attack').check();
  await expect.poll(setup).toEqual({ active: 1, declared: 'attack', loot_plays: 2, attacks: 2, purchases: 3 });
  // The declared attack is used (R-TURN-07): one of the two is left.
  // The window opens with the active player (R-PRIO-02), so player 1
  // (seat 0) holds no priority and can't pass; an allowed pass would
  // run on into the target question.
  await pass({ allowed: false, active: 1, attacks: 1 }, 0);

  // declared purchase: the purchase is used (R-SHOP-05).
  await declared('purchase').check();
  await expect.poll(setup).toEqual({ active: 1, declared: 'purchase', loot_plays: 2, attacks: 2, purchases: 3 });
  await pass({ allowed: false, active: 1, attacks: 2 }, 0);

  // Back and forward, then a reload: every answer stays.
  const want = { players: 3, seats, active: 1, phase: 'action', declared: 'purchase', lootPlays: 2, attacks: 2, purchases: 3 };
  await expect.poll(async () => draftOf(page)).toEqual(want);
  await page.getByRole('button', { name: en('site.build.back') }).click();
  await expect(page.getByRole('heading', { name: en('site.build.step.characters'), level: 2 })).toBeVisible();
  await page.getByRole('button', { name: en('site.build.next') }).click();
  await expect(declared('purchase')).toBeChecked();
  await page.reload();
  await expect(declared('purchase')).toBeChecked();
  await expect(radio('site.build.stage.active.option', { n: 2, character: 'Maggy' })).toBeChecked();
  await expect(count('loot_plays')).toHaveValue('2');
  expect(await draftOf(page)).toEqual(want);

  // Player 3 has the turn; 2 players leave the seat out of the payload,
  // and Stage says it needs an answer (ADR 038, 7). 3 again brings it.
  await radio('site.build.stage.active.option', { n: 3, character: 'Cain' }).check();
  await crumbs.getByRole('link', { name: en('site.build.step.players'), exact: true }).click();
  await page.getByRole('radio', { name: en('site.build.players.option', { n: 2 }) }).check();
  await expect(crumbs.getByRole('link', { name: startsWith(en('site.build.step.stage')) })).toContainText(en('site.build.needs_answer'));
  await crumbs.getByRole('link', { name: startsWith(en('site.build.step.stage')) }).click();
  await expect(page.getByText(en('site.build.stage.active.beyond', { n: 3 }))).toBeVisible();
  await expect(page.getByRole('radio', { name: startsWith('Player'), checked: true })).toHaveCount(0);
  await expect.poll(async () => (await draftOf(page)).active).toBe(2);
  expect((await setup()).active).toBeUndefined();
  // Later steps need only Characters (ADR 038, 9.4).
  await expect(page.getByRole('button', { name: en('site.build.next') })).toBeEnabled();
  await crumbs.getByRole('link', { name: en('site.build.step.players'), exact: true }).click();
  await page.getByRole('radio', { name: en('site.build.players.option', { n: 3 }) }).check();
  await expect.poll(setup).toEqual({ active: 2, declared: 'purchase', loot_plays: 2, attacks: 2, purchases: 3 });
});

test('the stage step fits a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${site}#/en/build/stage/${await encodeDraft({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }], phase: 'loot' })}`);
  await expect(page.getByRole('radio', { name: startsWith(en('site.build.stage.phase.loot')) })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'site-build-stage-phone');
});

// The Players' cards step (26.7, ADR 038 item 8.4): items, hand and
// souls from the picker, cents, damage, dead, deactivated cards and
// counters, one seat at a time. Each field's payload is as the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md Fields name it, and the engine accepts it.
test("each of the players' cards goes into the payload; the engine accepts it", async ({ page }) => {
  const seats = [
    { character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] },
    { character: 'maggy', items: ['yum_heart'], eternal: ['yum_heart'] },
  ];
  const seat = page.getByRole('region', { name: en('site.build.seat', { n: 1 }) });
  const picker = (key: string) => page.getByRole('region', { name: en(key, { n: 1 }) });
  const button = (key: string) => seat.getByRole('button', { name: en(key), exact: true });
  const players = async () => buildPayload(await draftOf(page)).setup.players;

  await page.goto(`${site}#/en/build/cards/${await encodeDraft({ players: 2, seats })}`);
  await expect(page.getByRole('heading', { name: en('site.build.step.cards'), level: 2 })).toBeVisible();
  await expect(page.getByRole('radio', { name: en('site.build.cards.seat_option', { n: 1, character: 'Isaac' }) })).toBeChecked();

  // Items: treasure cards. The D6 and Yum Heart have one copy each
  // (b2.json "copies": 1), and the players have them already.
  await button('site.build.cards.items_add').click();
  const items = picker('site.build.cards.items_picker');
  await expect(items.getByRole('button', { name: 'The D6', exact: true })).toBeDisabled();
  await expect(items.getByRole('button', { name: 'Yum Heart', exact: true })).toBeDisabled();
  await expect(items.getByRole('button', { name: 'A Penny!', exact: true })).toHaveCount(0);
  await items.getByRole('searchbox', { name: en('site.build.picker.search') }).fill('boomer');
  await items.getByRole('button', { name: 'Boomerang', exact: true }).click();
  await expect(items.getByRole('button', { name: 'Boomerang', exact: true })).toBeDisabled();
  await button('site.build.cards.done').click();

  // Hand: loot cards. A Penny! has 6 copies (b2.json), so a second one
  // can be picked.
  await button('site.build.cards.hand_add').click();
  const hand = picker('site.build.cards.hand_picker');
  await hand.getByRole('searchbox', { name: en('site.build.picker.search') }).fill('penny');
  await hand.getByRole('button', { name: 'A Penny!', exact: true }).click();
  await hand.getByRole('button', { name: 'A Penny!', exact: true }).click();
  await expect(hand.getByRole('button', { name: 'A Penny!', exact: true })).toBeEnabled();
  await button('site.build.cards.done').click();

  // Souls: a boss with a soul icon.
  await button('site.build.cards.souls_add').click();
  const souls = picker('site.build.cards.souls_picker');
  await expect(souls.getByRole('button', { name: 'Boomerang', exact: true })).toHaveCount(0);
  await souls.getByRole('button', { name: 'Monstro', exact: true }).click();
  await button('site.build.cards.done').click();

  await seat.getByLabel(en('site.build.cards.cents')).fill('3');
  await seat.getByLabel(en('site.build.cards.damage')).selectOption('1');
  await seat.getByRole('checkbox', { name: en('site.build.cards.deactivate', { card: 'Boomerang' }) }).check();
  await button('site.build.cards.counter_add').click();
  const counter = seat.getByRole('list', { name: en('site.build.cards.counters_title', { n: 1 }) }).getByRole('listitem').first();
  await counter.getByLabel(en('site.build.cards.counter_card')).selectOption('the_d6');
  await counter.getByLabel(en('site.build.cards.counter_count')).fill('2');
  await shot(page, 'site-build-cards');

  // Player 2: dead, with damage up to Maggy's HP (2, her card's stat).
  await page.getByRole('radio', { name: en('site.build.cards.seat_option', { n: 2, character: 'Maggy' }) }).check();
  const seat2 = page.getByRole('region', { name: en('site.build.seat', { n: 2 }) });
  await expect(seat2.getByLabel(en('site.build.cards.damage')).locator('option')).toHaveText(['0', '1']);
  await seat2.getByRole('checkbox', { name: en('site.build.cards.dead'), exact: true }).check();
  await seat2.getByLabel(en('site.build.cards.damage')).selectOption('2');
  await seat2.getByRole('checkbox', { name: en('site.build.cards.deactivate', { card: 'Maggy' }) }).check();
  await seat2.getByRole('button', { name: en('site.build.cards.counter_add') }).click();
  const counter2 = seat2.getByRole('list', { name: en('site.build.cards.counters_title', { n: 2 }) }).getByRole('listitem').first();
  await counter2.getByLabel(en('site.build.cards.counter_card')).selectOption('player');
  await counter2.getByLabel(en('site.build.cards.counter_name')).fill('fear');

  // The wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md Fields: lists of refs, numbers, dead,
  // deactivated refs or "character", counters {card, name, count}.
  const want = [
    {
      character: 'isaac',
      items: ['the_d6', 'boomerang'],
      hand: ['a_penny', 'a_penny'],
      souls: ['monstro'],
      cents: 3,
      damage: 1,
      deactivated: ['boomerang'],
      counters: [{ card: 'the_d6', count: 2 }],
      eternal: ['the_d6'],
    },
    { character: 'maggy', items: ['yum_heart'], damage: 2, dead: true, deactivated: ['character'], counters: [{ card: 'player', name: 'fear', count: 1 }], eternal: ['yum_heart'] },
  ];
  await expect.poll(players).toEqual(want);

  // The engine builds that table. The active player can't pass in the
  // open action phase (R-TURN-09), so the move is refused and the table
  // is as set up. Isaac's HP is 2 (his card's stat): 1 left with 1
  // damage. Monstro's soul icon is worth 1 (its card).
  const payload = {
    ...buildPayload(await draftOf(page)),
    action: { player: 0, kind: 'pass' },
    expect: {
      allowed: false,
      rule: 'R-TURN-09',
      after: [
        {
          player: 0,
          cents: 3,
          damage: 1,
          hp: 1,
          souls: 1,
          items: ['the_d6', 'boomerang'],
          hand_cards: ['a_penny', 'a_penny'],
          soul_cards: ['monstro'],
          deactivated: ['boomerang'],
          counters: [{ card: 'the_d6', count: 2 }],
        },
        { player: 1, damage: 2, dead: true, items: ['yum_heart'], deactivated: ['character'], counters: [{ card: 'player', name: 'fear', count: 1 }] },
      ],
    },
  };
  const answer = await checkIn(page, payload);
  expect(answer.error, JSON.stringify(payload)).toBeUndefined();
  expect(answer.mismatch, JSON.stringify(payload)).toBeUndefined();
  expect(answer.matches).toBe(true);

  // A reload keeps every answer.
  await page.reload();
  await expect(page.getByRole('heading', { name: en('site.build.step.cards'), level: 2 })).toBeVisible();
  await expect(seat.getByLabel(en('site.build.cards.cents'))).toHaveValue('3');
  expect(await players()).toEqual(want);

  // Removing Boomerang drops its deactivated mark from the payload.
  await seat.getByRole('button', { name: en('site.build.items.remove', { card: 'Boomerang' }) }).click();
  await expect.poll(async () => (await players())?.[0]?.deactivated).toBeUndefined();
  expect((await draftOf(page)).seats?.[0]?.deactivated).toEqual(['boomerang']);
});

// Trinkets and HP from items (26.13): the items picker offers b2's
// Trinket Cards, and the damage limit is the engine's HP with the items
// in play. Isaac's HP is 2 (his card's HP stat); Breakfast says "+1{HP}"
// (b2.json), so with it his HP is 3. Bloody Penny is a b2 Trinket Card.
test('a trinket item makes a payload the engine accepts; an HP item raises the damage limit', async ({ page }) => {
  const seats = [{ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] }, { character: 'maggy' }];
  const seat = page.getByRole('region', { name: en('site.build.seat', { n: 1 }) });
  const button = (key: string) => seat.getByRole('button', { name: en(key), exact: true });
  const damage = seat.getByLabel(en('site.build.cards.damage'));
  const items = page.getByRole('region', { name: en('site.build.cards.items_picker', { n: 1 }) });
  const search = items.getByRole('searchbox', { name: en('site.build.picker.search') });

  await page.goto(`${site}#/en/build/cards/${await encodeDraft({ players: 2, seats })}`);
  await expect(damage.locator('option')).toHaveText(['0', '1']);
  await expect(seat).toContainText(en('site.build.cards.damage_hint', { hp: 2 }));

  await button('site.build.cards.items_add').click();
  await search.fill('breakfast');
  await items.getByRole('button', { name: 'Breakfast', exact: true }).click();
  await search.fill('bloody');
  await items.getByRole('button', { name: 'Bloody Penny', exact: true }).click();
  await button('site.build.cards.done').click();

  // Breakfast: HP 3, so up to 2 damage alive (R-DEATH-01).
  await expect(damage.locator('option')).toHaveText(['0', '1', '2']);
  await expect(seat).toContainText(en('site.build.cards.damage_hint', { hp: 3 }));
  await damage.selectOption('2');
  await shotOf(seat, 'site-build-cards-hp');
  await expect.poll(async () => buildPayload(await draftOf(page)).setup.players?.[0]).toEqual({
    character: 'isaac',
    items: ['the_d6', 'breakfast', 'bloody_penny'],
    damage: 2,
    eternal: ['the_d6'],
  });

  // The engine builds that table: the trinket is an item in play, and
  // Isaac has 3 HP with 2 damage, so 1 left. The active player can't
  // pass in the open action phase (R-TURN-09).
  const payload = {
    ...buildPayload(await draftOf(page)),
    action: { player: 0, kind: 'pass' },
    expect: { allowed: false, rule: 'R-TURN-09', after: [{ player: 0, damage: 2, hp: 1, items: ['the_d6', 'breakfast', 'bloody_penny'] }] },
  };
  const answer = await checkIn(page, payload);
  expect(answer.error, JSON.stringify(payload)).toBeUndefined();
  expect(answer.mismatch, JSON.stringify(payload)).toBeUndefined();
  expect(answer.matches).toBe(true);

  // Without Breakfast the HP is 2 again; the damage drops to fit.
  await seat.getByRole('button', { name: en('site.build.items.remove', { card: 'Breakfast' }) }).click();
  await expect(damage.locator('option')).toHaveText(['0', '1']);
  await expect.poll(async () => (await draftOf(page)).seats?.[0]?.damage).toBe(1);
});

test("the players' cards step fits a phone", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const seats = [
    { character: 'isaac', items: ['the_d6'], eternal: ['the_d6'], hand: ['a_penny'], counters: [{ card: 'the_d6', count: 2 }] },
    { character: 'maggy', items: ['yum_heart'], eternal: ['yum_heart'] },
  ];
  await page.goto(`${site}#/en/build/cards/${await encodeDraft({ players: 2, seats })}`);
  const seat = page.getByRole('region', { name: en('site.build.seat', { n: 1 }) });
  await seat.getByRole('button', { name: en('site.build.cards.souls_add'), exact: true }).click();
  await expect(page.getByRole('region', { name: en('site.build.cards.souls_picker', { n: 1 }) }).getByRole('button', { name: 'Monstro', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'site-build-cards-phone');
});

// The Table step (26.8, ADR 038 item 8.5): the cards no player controls.
// Monster and shop slots, bonus souls, damage and counters on them, deck
// tops and dice rolls; each field's payload is as the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md Fields name it, and the engine accepts it.
test('each table field goes into the payload; the engine accepts it', async ({ page }) => {
  const seats = [
    { character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] },
    { character: 'maggy', items: ['yum_heart'], eternal: ['yum_heart'] },
  ];
  const region = (key: string, values?: Record<string, string | number>) => page.getByRole('region', { name: en(key, values) });
  const button = (key: string, values?: Record<string, string | number>) => page.getByRole('button', { name: en(key, values), exact: true });
  const done = () => button('site.build.cards.done').click();
  const card = (picker: ReturnType<typeof region>, name: string) => picker.getByRole('button', { name, exact: true });
  const setup = async () => {
    const s = buildPayload(await draftOf(page)).setup;
    delete s.players;
    return s;
  };

  await page.goto(`${site}#/en/build/table/${await encodeDraft({ players: 2, seats })}`);
  await expect(page.getByRole('heading', { name: en('site.build.step.table'), level: 2 })).toBeVisible();

  // Monster slots: monsters only. Chest is an event, a monster-deck card
  // without a stat block, so it is no monster in a slot (R-CARD-09).
  await button('site.build.table.monsters_add').click();
  const monsters = region('site.build.table.monsters_picker');
  await expect(card(monsters, 'Chest')).toHaveCount(0);
  await card(monsters, 'Fly').click();
  await card(monsters, 'Big Spider').click();
  // A game starts with 2 monster slots (R-SETUP-04): no third.
  await expect(monsters).toHaveCount(0);
  await expect(page.getByText(en('site.build.table.full'))).toBeVisible();
  await done();
  await expect(button('site.build.table.monsters_add')).toBeDisabled();

  // Damage leaves a monster at least 1 HP (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md,
  // monster_damage): Fly's HP is 1 and Big Spider's 3 (b2.json).
  await expect(page.getByLabel(en('site.build.table.damage_of', { card: 'Fly' })).locator('option')).toHaveText(['0']);
  const spider = page.getByLabel(en('site.build.table.damage_of', { card: 'Big Spider' }));
  await expect(spider.locator('option')).toHaveText(['0', '1', '2']);
  await spider.selectOption('2');

  // Shop: treasure deck cards. The D6 is Isaac's starting item, which
  // comes with him, not from the deck (R-SETUP-07); Yum Heart is Maggy's.
  await button('site.build.table.shop_add').click();
  const shop = region('site.build.table.shop_picker');
  await expect(card(shop, 'The D6')).toHaveCount(0);
  await card(shop, 'Boomerang').click();
  await done();

  await button('site.build.table.bonus_souls_add').click();
  await card(region('site.build.table.bonus_souls_picker'), 'Soul Of Greed').click();
  await done();

  await button('site.build.cards.counter_add').click();
  const counter = page.getByRole('list', { name: en('site.build.table.counters_title') }).getByRole('listitem').first();
  await counter.getByLabel(en('site.build.cards.counter_card')).selectOption('soul_of_greed');
  await counter.getByLabel(en('site.build.cards.counter_count')).fill('2');

  // Deck tops, top first. Ambush! (an event) and Monstro are monster
  // deck cards; Fly has one copy (b2.json), so on the table it is off in
  // another list.
  await button('site.build.table.deck_add', { deck: en('site.build.table.deck.monster') }).click();
  const monsterDeck = region('site.build.table.deck_picker', { deck: en('site.build.table.deck.monster') });
  await expect(card(monsterDeck, 'Fly')).toBeDisabled();
  await expect(card(monsterDeck, 'Fly')).toContainText(en('site.build.picker.on_table'));
  await card(monsterDeck, 'Ambush!').click();
  await card(monsterDeck, 'Monstro').click();
  await done();
  await page.getByRole('button', { name: en('site.build.table.up_label', { card: 'Monstro' }) }).click();
  await expect(page.getByRole('list', { name: en('site.build.table.deck_list', { deck: en('site.build.table.deck.monster') }) }).getByRole('listitem')).toHaveText([
    startsWith('Monstro'),
    startsWith('Ambush!'),
  ]);
  await button('site.build.table.deck_add', { deck: en('site.build.table.deck.loot') }).click();
  const lootDeck = region('site.build.table.deck_picker', { deck: en('site.build.table.deck.loot') });
  await expect(card(lootDeck, 'Boomerang')).toHaveCount(0);
  await lootDeck.getByRole('searchbox', { name: en('site.build.picker.search') }).fill('bomb');
  await card(lootDeck, 'Bomb!').click();
  await done();

  // Rolls: in order, each 1 to 6 (R-DICE-01).
  await button('site.build.table.rolls_add').click();
  await button('site.build.table.rolls_add').click();
  await page.getByLabel(en('site.build.table.roll', { n: 1 }), { exact: true }).selectOption('6');
  await expect(page.getByLabel(en('site.build.table.roll', { n: 2 }), { exact: true }).locator('option')).toHaveText(['1', '2', '3', '4', '5', '6']);
  await page.evaluate(() => {
    document.querySelector('.crumbs')?.scrollIntoView();
  });
  await shot(page, 'site-build-table');

  // The wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md Fields: slot lists of refs, damage by
  // ref, counters {card, count}, deck tops by deck name, rolls.
  const want = {
    monsters: ['fly', 'big_spider'],
    shop: ['boomerang'],
    bonus_souls: ['soul_of_greed'],
    monster_damage: { big_spider: 2 },
    counters: [{ card: 'soul_of_greed', count: 2 }],
    decks: { loot: ['bomb'], monster: ['monstro', 'ambush'] },
    rolls: [6, 1],
  };
  await expect.poll(setup).toEqual(want);

  // The engine builds that table. The active player can't pass in the
  // open action phase (R-TURN-09), so the move is refused and the table
  // is as set up: Big Spider has 3 HP (b2.json), 1 left with 2 damage;
  // Fly 1. The decks' tops are as put, top first.
  const payload = {
    ...buildPayload(await draftOf(page)),
    action: { player: 0, kind: 'pass' },
    expect: {
      allowed: false,
      rule: 'R-TURN-09',
      monsters: [
        { slot: 1, card: 'fly', damage: 0, hp: 1 },
        { slot: 2, card: 'big_spider', damage: 2, hp: 1 },
      ],
      counters: [{ card: 'soul_of_greed', count: 2 }],
      decks: { loot: ['bomb'], monster: ['monstro', 'ambush'] },
    },
  };
  const answer = await checkIn(page, payload);
  expect(answer.error, JSON.stringify(payload)).toBeUndefined();
  expect(answer.mismatch, JSON.stringify(payload)).toBeUndefined();
  expect(answer.matches).toBe(true);

  // Back, forward and a reload keep every answer.
  await button('site.build.back').click();
  await expect(page.getByRole('heading', { name: en('site.build.step.cards'), level: 2 })).toBeVisible();
  await button('site.build.next').click();
  await expect(spider).toHaveValue('2');
  await page.reload();
  await expect(page.getByLabel(en('site.build.table.roll', { n: 1 }), { exact: true })).toHaveValue('6');
  expect(await setup()).toEqual(want);

  // Big Spider out of its slot: its damage leaves the payload; the
  // draft keeps it.
  await page.getByRole('button', { name: en('site.build.items.remove', { card: 'Big Spider' }) }).click();
  await expect.poll(async () => (await setup()).monster_damage).toBeUndefined();
  expect((await draftOf(page)).monsterDamage).toEqual({ big_spider: 2 });
});

// Copies (26.7, 26.8): a card is in one place only, unless its set has
// more copies; the count covers the seats and the table. Boomerang and
// Fly have one copy each (b2.json).
test('a card a player has is off on the table; a raised count over the copies marks Table', async ({ page }) => {
  const seats = [{ character: 'isaac', items: ['boomerang'] }, { character: 'maggy' }, { character: 'cain', items: ['boomerang'] }];
  const crumbs = page.getByRole('navigation', { name: en('site.build.steps') });
  await page.goto(`${site}#/en/build/table/${await encodeDraft({ players: 2, seats })}`);
  await page.getByRole('button', { name: en('site.build.table.shop_add'), exact: true }).click();
  const shop = page.getByRole('region', { name: en('site.build.table.shop_picker') });
  await expect(shop.getByRole('button', { name: 'Boomerang', exact: true })).toBeDisabled();
  await expect(shop.getByRole('button', { name: 'Boomerang', exact: true })).toContainText(en('site.build.picker.taken', { n: 1 }));

  // Seat 3 is beyond the count; with 3 players its Boomerang is a second
  // one. A card on the table and at a seat marks both steps.
  await page.goto(`${site}#/en/build/table/${await encodeDraft({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain', items: ['boomerang'] }], shop: ['boomerang'] })}`);
  await expect(crumbs.getByRole('link', { name: startsWith(en('site.build.step.table')) })).not.toContainText(en('site.build.needs_answer'));
  await crumbs.getByRole('link', { name: en('site.build.step.players'), exact: true }).click();
  await page.getByRole('radio', { name: en('site.build.players.option', { n: 3 }) }).check();
  await expect(crumbs.getByRole('link', { name: startsWith(en('site.build.step.table')) })).toContainText(en('site.build.needs_answer'));
  await expect(crumbs.getByRole('link', { name: startsWith(en('site.build.step.cards')) })).toContainText(en('site.build.needs_answer'));
  await crumbs.getByRole('link', { name: startsWith(en('site.build.step.table')) }).click();
  await expect(page.getByText(en('site.build.table.too_many', { cards: 'Boomerang' }))).toBeVisible();
  // Later steps need only Characters (ADR 038, 9.4).
  await expect(page.getByRole('button', { name: en('site.build.next') })).toBeEnabled();
});

test('the table step fits a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const draft = {
    players: 2,
    seats: [{ character: 'isaac' }, { character: 'maggy' }],
    monsters: ['fly', 'big_spider'],
    monsterDamage: { big_spider: 1 },
    shop: ['boomerang'],
    tableCounters: [{ card: 'fly', count: 1 }],
    decks: { monster: ['monstro', 'chest'] },
    rolls: [6, 1],
  };
  await page.goto(`${site}#/en/build/table/${await encodeDraft(draft)}`);
  await page.getByRole('button', { name: en('site.build.table.bonus_souls_add'), exact: true }).click();
  await expect(page.getByRole('region', { name: en('site.build.table.bonus_souls_picker') }).getByRole('button', { name: 'Soul Of Greed', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'site-build-table-phone');
});

// fileSituation reads a b2 situation test file (ADR 034), from the copy
// of the engine's files mise run e2e makes (ADR 055).
function fileSituation(path: string): { title: string; setup: unknown; action: unknown; expect?: unknown } {
  return JSON.parse(readFileSync(join(root, '.cache', 'engine', 'cards', 'b2', 'testdata', 'situations', path), 'utf8')) as {
    title: string;
    setup: unknown;
    action: unknown;
  };
}

interface FullAnswer extends CheckAnswer {
  allowed?: boolean;
  rule?: string;
  events?: unknown[];
}

// fullCheckIn runs fourSouls.check on a payload in the page.
async function fullCheckIn(page: Page, payload: unknown): Promise<FullAnswer> {
  return checkIn(page, payload);
}

// The done-when of 26.9 (3.1, 3.2): a situation built from scratch, by
// clicks, gets the same answer as a b2 test file. The file is
// interactions/lucky-foot-bomb.json: a roll of 2, Bomb! and Lucky Foot
// on the stack, and Isaac passes. The wizard's setup and action must be
// the file's, and fourSouls.check must answer both alike. The expect is
// the user's own, from Bomb!'s text ("Deal 1 damage to a player").
test('a situation built from scratch gets the same answer as the b2 file lucky-foot-bomb', async ({ page }) => {
  const file = fileSituation('interactions/lucky-foot-bomb.json');
  const next = page.getByRole('button', { name: en('site.build.next') });
  const heading = (key: string) => page.getByRole('heading', { name: en(key), level: 2 });
  const button = (key: string, values?: Record<string, string | number>) => page.getByRole('button', { name: en(key, values), exact: true });
  const item = (n: number, kind: string) => page.getByRole('listitem', { name: en('site.build.stack.item', { n, kind: en(`site.build.stack.kind.${kind}`) }) });

  // Players and characters: Isaac and Maggy.
  await page.goto(`${site}#/en/build/players`);
  await page.getByRole('radio', { name: en('site.build.players.option', { n: 2 }) }).check();
  await next.click();
  await page.getByRole('region', { name: en('site.build.characters.picker', { n: 1 }) }).getByRole('button', { name: 'Isaac', exact: true }).click();
  await page.getByRole('region', { name: en('site.build.characters.picker', { n: 2 }) }).getByRole('button', { name: 'Maggy', exact: true }).click();
  await next.click();

  // Stage: Isaac's turn, the open action phase: both the defaults.
  await expect(heading('site.build.step.stage')).toBeVisible();
  await expect(page.getByRole('radio', { name: en('site.build.stage.active.option', { n: 1, character: 'Isaac' }) })).toBeChecked();
  await next.click();

  // Players' cards: Isaac has only Lucky Foot, tapped (its ↷ is paid).
  await expect(heading('site.build.step.cards')).toBeVisible();
  const seat = page.getByRole('region', { name: en('site.build.seat', { n: 1 }) });
  await seat.getByRole('button', { name: en('site.build.items.remove', { card: 'The D6' }) }).click();
  await seat.getByRole('button', { name: en('site.build.cards.items_add'), exact: true }).click();
  const items = page.getByRole('region', { name: en('site.build.cards.items_picker', { n: 1 }) });
  await items.getByRole('searchbox', { name: en('site.build.picker.search') }).fill('lucky');
  await items.getByRole('button', { name: 'Lucky Foot', exact: true }).click();
  await seat.getByRole('button', { name: en('site.build.cards.done'), exact: true }).click();
  await seat.getByRole('checkbox', { name: en('site.build.cards.deactivate', { card: 'Lucky Foot' }) }).check();
  // Maggy has no item: her Yum Heart goes out.
  await page.getByRole('radio', { name: en('site.build.cards.seat_option', { n: 2, character: 'Maggy' }) }).check();
  await page.getByRole('region', { name: en('site.build.seat', { n: 2 }) }).getByRole('button', { name: en('site.build.items.remove', { card: 'Yum Heart' }) }).click();
  await next.click();
  await expect(heading('site.build.step.table')).toBeVisible();
  await next.click();

  // Stack, bottom first: Isaac's roll of 2, his Bomb! on Maggy, his
  // Lucky Foot on the roll.
  await expect(heading('site.build.step.stack')).toBeVisible();
  await button('site.build.stack.add.roll').click();
  await item(1, 'roll').getByLabel(en('site.build.stack.roll')).selectOption('2');
  await button('site.build.stack.add.play').click();
  const loot = page.getByRole('region', { name: en('site.build.stack.loot_picker', { n: 2 }) });
  await loot.getByRole('searchbox', { name: en('site.build.picker.search') }).fill('bomb');
  await loot.getByRole('button', { name: 'Bomb!', exact: true }).click();
  await item(2, 'play').getByRole('button', { name: en('site.build.choices.add') }).click();
  await item(2, 'play').getByLabel(en('site.build.choices.choice', { n: 1 }), { exact: true }).fill('player 2 (maggy)');
  await button('site.build.stack.add.activate').click();
  // Only cards Isaac has in play with a ↷ ability: Isaac and Lucky Foot.
  const card = item(3, 'activate').getByLabel(en('site.build.stack.card'));
  await expect(card.locator('option')).toHaveText([en('site.build.stack.pick_card'), 'Isaac', 'Lucky Foot']);
  await card.selectOption({ label: 'Lucky Foot' });
  await item(3, 'activate').getByRole('button', { name: en('site.build.choices.add') }).click();
  await item(3, 'activate').getByLabel(en('site.build.choices.choice', { n: 1 }), { exact: true }).fill('ask.roll_of 2');
  await shot(page, 'site-build-stack');
  await next.click();

  // Goal: the holder of priority, Isaac (the top item's owner), passes;
  // the choice answers Lucky Foot's amount.
  await expect(heading('site.build.step.goal')).toBeVisible();
  await page.getByRole('textbox', { name: en('site.build.goal.title'), exact: true }).fill(file.title);
  await page.getByRole('radio', { name: startsWith(en('site.build.goal.kind.pass')) }).check();
  const move = page.getByRole('region', { name: en('site.build.goal.question') });
  await move.getByRole('button', { name: en('site.build.choices.add') }).click();
  await move.getByLabel(en('site.build.choices.choice', { n: 1 }), { exact: true }).fill('2');
  await page.getByRole('checkbox', { name: en('site.build.goal.expect.on') }).check();
  await page.getByRole('button', { name: en('site.build.goal.after.add') }).click();
  const check = page.getByRole('listitem', { name: en('site.build.goal.after.entry', { n: 1 }) });
  await check.getByLabel(en('site.build.goal.after.player')).selectOption({ label: en('site.build.cards.seat_option', { n: 2, character: 'Maggy' }) });
  await check.getByLabel(en('site.build.goal.after.value')).fill('1');
  await shot(page, 'site-build-goal');
  await next.click();

  // Review: the payload is the file's setup and action. The file names
  // seat 0 as active; the wizard leaves that default out (setup.active).
  await expect(heading('site.build.step.review')).toBeVisible();
  const built = JSON.parse(await page.getByLabel(en('site.build.review.payload')).inputValue()) as { setup: object; action: unknown };
  expect({ active: 0, ...built.setup }).toEqual(file.setup);
  expect(built.action).toEqual(file.action);
  expect(built).toMatchObject({ title: file.title, expect: { allowed: true, after: [{ player: 1, damage: 1 }] } });
  await expect(page.locator('.answer').getByRole('heading', { name: en('site.check.allowed') })).toBeVisible();
  await expect(page.locator('.answer')).toContainText(en('site.check.matches'));
  await shot(page, 'site-build-review');

  // The same answer as the file: allowed, no rule, the same events.
  const fromFile = await fullCheckIn(page, file);
  const fromWizard = await fullCheckIn(page, built);
  expect(fromFile.error).toBeUndefined();
  expect(fromFile.matches, JSON.stringify(fromFile.mismatch)).toBe(true);
  expect(fromWizard.matches, JSON.stringify(fromWizard.mismatch)).toBe(true);
  expect({ allowed: fromWizard.allowed, rule: fromWizard.rule, events: fromWizard.events }).toEqual({ allowed: fromFile.allowed, rule: fromFile.rule, events: fromFile.events });

  // Run opens the check view with this payload and its answer.
  await page.getByRole('button', { name: en('site.build.review.run') }).click();
  await expect(page).toHaveURL(/#\/en\/check\/[A-Za-z0-9_-]+$/);
  await expect(page.locator('.answer').getByRole('heading', { name: en('site.check.allowed') })).toBeVisible();
  await expect(page.locator('.answer')).toContainText(en('site.check.matches'));
  expect(JSON.parse(await page.getByLabel(en('site.check.payload')).inputValue())).toEqual(built);
  // Back returns to the review.
  await page.goBack();
  await expect(heading('site.build.step.review')).toBeVisible();
});

// Review (26.9, ADR 038 items 8.8 and 11.2): the links. Copy link opens
// the same situation on the check page; the constructor link opens the
// same draft at Review.
test('review: a copied link opens the same situation; the constructor link the same draft', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const draft: Draft = {
    players: 2,
    seats: [{ character: 'isaac', hand: ['a_penny'] }, { character: 'maggy' }],
    goal: { title: 'Does A Penny! give Isaac 1 cent?', kind: 'play', card: 'a_penny', expect: true, after: [{ player: 0, field: 'cents', value: 1 }] },
  };
  await page.goto(`${site}#/en/build/review/${await encodeDraft(draft)}`);
  await expect(page.locator('.answer').getByRole('heading', { name: en('site.check.allowed') })).toBeVisible();
  const payload = JSON.parse(await page.getByLabel(en('site.build.review.payload')).inputValue()) as unknown;
  expect(payload).toEqual(buildPayload(draft));

  await page.getByRole('button', { name: en('site.check.copy_link') }).click();
  const link = await page.getByRole('textbox', { name: en('site.build.review.link') }).inputValue();
  expect(link).toMatch(/#\/en\/check\/[A-Za-z0-9_-]+$/);
  await expect(page.getByRole('status')).toBeVisible();
  const other = await context.newPage();
  await other.goto(link);
  await expect(other.locator('.answer').getByRole('heading', { name: en('site.check.allowed') })).toBeVisible();
  await expect(other.locator('.answer')).toContainText(en('site.check.matches'));
  expect(JSON.parse(await other.getByLabel(en('site.check.payload')).inputValue())).toEqual(payload);

  await page.getByRole('button', { name: en('site.build.review.copy_build') }).click();
  const build = await page.getByRole('textbox', { name: en('site.build.review.link') }).inputValue();
  expect(build).toMatch(/#\/en\/build\/review\/[A-Za-z0-9_-]+$/);
  const third = await context.newPage();
  await third.goto(build);
  await expect(third.getByRole('heading', { name: en('site.build.step.review'), level: 2 })).toBeVisible();
  expect(await draftOf(third)).toEqual(draft);
});

// An engine error links to the step its field belongs to (ADR 038 item
// 12.2). An attack roll on the stack with a declared attack is an error
// that names the stack item (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Windows: the
// target is chosen only after the declaration's window, R-ATK-02).
test('review: an engine error links to the step its field belongs to', async ({ page }) => {
  const draft: Draft = {
    players: 2,
    seats: [{ character: 'isaac' }, { character: 'maggy' }],
    declared: 'attack',
    monsters: ['fly'],
    stack: [{ kind: 'attack_roll', roll: 3, card: 'fly' }],
    goal: { kind: 'pass' },
  };
  await page.goto(`${site}#/en/build/review/${await encodeDraft(draft)}`);
  const error = page.locator('.answer.error');
  await expect(error.getByRole('heading', { name: en('site.check.error') })).toBeVisible();
  await expect(error).toContainText('R-ATK-02');
  await error.getByRole('link', { name: en('site.build.review.fix', { step: en('site.build.step.stack') }) }).click();
  await expect(page.getByRole('heading', { name: en('site.build.step.stack'), level: 2 })).toBeVisible();
  await expect(page).toHaveURL(/#\/en\/build\/stack\//);

  // No action yet: the engine says it needs one, which is the Goal's.
  await page.goto(`${site}#/en/build/review/${await encodeDraft({ players: 2, seats: draft.seats })}`);
  await page.locator('.answer.error').getByRole('link', { name: en('site.build.review.fix', { step: en('site.build.step.goal') }) }).click();
  await expect(page.getByRole('heading', { name: en('site.build.step.goal'), level: 2 })).toBeVisible();
});

// The Stack step (26.9, ADR 038 item 8.6): each kind's payload is as
// the wiki Stacked items table has it; an item offers only what the
// draft has; priority is offered as the wiki's Priority section says.
test('each stack kind goes into the payload; priority follows the window', async ({ page }) => {
  const draft: Draft = {
    players: 2,
    seats: [
      { character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] },
      { character: 'maggy', items: ['yum_heart'], eternal: ['yum_heart'] },
    ],
    monsters: ['fly', 'big_spider'],
  };
  const button = (key: string) => page.getByRole('button', { name: en(key), exact: true });
  const item = (n: number, kind: string) => page.getByRole('listitem', { name: en('site.build.stack.item', { n, kind: en(`site.build.stack.kind.${kind}`) }) });
  const priority = (n: number, character: string) => page.getByRole('radio', { name: en('site.build.cards.seat_option', { n, character }), exact: true });
  const stack = async () => buildPayload(await draftOf(page)).setup.stack;

  await page.goto(`${site}#/en/build/stack/${await encodeDraft(draft)}`);
  await expect(page.getByText(en('site.build.stack.empty'))).toBeVisible();
  // The open action phase with an empty stack: only the active player
  // holds priority (R-TURN-09).
  await expect(priority(2, 'Maggy')).toBeDisabled();
  await expect(page.getByText(en('site.build.stack.priority.only_active'))).toBeVisible();

  // A trigger of the active player: a card of theirs with a triggered
  // ability (The D6: "At the end of your turn, recharge this.", b2.json),
  // or a monster's in a slot (R-CARD-36): Big
  // Spider's "When this dies". Fly has no ability text.
  await button('site.build.stack.add.trigger').click();
  const trigger = item(1, 'trigger').getByLabel(en('site.build.stack.card'));
  await expect(trigger.locator('option')).toHaveText([en('site.build.stack.pick_card'), 'The D6', 'Big Spider']);
  await trigger.selectOption({ label: 'Big Spider' });
  await expect.poll(stack).toEqual([{ kind: 'trigger', card: 'big_spider', owner: 0 }]);

  // An activation by Maggy: her cards in play with a ↷ ability: her
  // character and Yum Heart (b2.json).
  await button('site.build.stack.add.activate').click();
  await item(2, 'activate').getByLabel(en('site.build.stack.owner')).selectOption({ label: en('site.build.cards.seat_option', { n: 2, character: 'Maggy' }) });
  const activate = item(2, 'activate').getByLabel(en('site.build.stack.card'));
  await expect(activate.locator('option')).toHaveText([en('site.build.stack.pick_card'), 'Maggy', 'Yum Heart']);
  await activate.selectOption({ label: 'Yum Heart' });
  await expect(item(2, 'activate')).not.toContainText(en('site.build.stack.gap.card'));

  // An attack roll: the active player's, on a monster in a slot.
  await button('site.build.stack.add.attack_roll').click();
  await expect(item(3, 'attack_roll')).toContainText(en('site.build.stack.attack_owner', { player: en('site.build.cards.seat_option', { n: 1, character: 'Isaac' }) }));
  await item(3, 'attack_roll').getByLabel(en('site.build.stack.roll')).selectOption('5');
  await item(3, 'attack_roll').getByLabel(en('site.build.stack.monster')).selectOption({ label: 'Fly' });
  await expect.poll(stack).toEqual([
    { kind: 'trigger', card: 'big_spider', owner: 0 },
    { kind: 'activate', card: 'yum_heart', owner: 1 },
    { kind: 'attack_roll', dice_roll: 5, card: 'fly', owner: 0 },
  ]);

  // With a stack, any seat may hold priority (wiki Priority).
  await expect(priority(2, 'Maggy')).toBeEnabled();
  await priority(2, 'Maggy').check();
  await expect.poll(async () => buildPayload(await draftOf(page)).setup.priority).toBe(1);

  // Move the attack roll to the bottom; remove the trigger.
  await page.getByRole('button', { name: en('site.build.stack.lower_label', { n: 3 }) }).click();
  await page.getByRole('button', { name: en('site.build.stack.lower_label', { n: 2 }) }).click();
  await page.getByRole('button', { name: en('site.build.stack.remove', { n: 2 }) }).click();
  await expect.poll(stack).toEqual([
    { kind: 'attack_roll', dice_roll: 5, card: 'fly', owner: 0 },
    { kind: 'activate', card: 'yum_heart', owner: 1 },
  ]);

  // Yum Heart removed on Players' cards: the item is left out, and Stack
  // needs an answer.
  const crumbs = page.getByRole('navigation', { name: en('site.build.steps') });
  await crumbs.getByRole('link', { name: en('site.build.step.cards'), exact: true }).click();
  await expect(page.getByRole('heading', { name: en('site.build.step.cards'), level: 2 })).toBeVisible();
  await page.getByRole('radio', { name: en('site.build.cards.seat_option', { n: 2, character: 'Maggy' }) }).check();
  await page.getByRole('button', { name: en('site.build.items.remove', { card: 'Yum Heart' }) }).click();
  await expect(crumbs.getByRole('link', { name: startsWith(en('site.build.step.stack')) })).toContainText(en('site.build.needs_answer'));
  await crumbs.getByRole('link', { name: startsWith(en('site.build.step.stack')) }).click();
  await expect(item(2, 'activate')).toContainText(en('site.build.stack.gap.gone'));
  await expect.poll(stack).toEqual([{ kind: 'attack_roll', dice_roll: 5, card: 'fly', owner: 0 }]);
  // The engine builds what is left: Isaac's attack roll of 5 on the Fly
  // waits. Only the active player ends the turn, so Maggy's end_turn is
  // refused before anything resolves; the setup has no error.
  const answer = (await checkIn(page, { ...buildPayload(await draftOf(page)), action: { player: 1, kind: 'end_turn' } })) as { error?: string; allowed?: boolean };
  expect(answer.error).toBeUndefined();
  expect(answer.allowed).toBe(false);
});

// The Goal step's expect: a refusal with its rule (26.9). The active
// player can't pass in the open action phase (R-TURN-09, wiki Priority).
test('goal: an expected refusal with its rule matches the engine', async ({ page }) => {
  const draft: Draft = { players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] };
  await page.goto(`${site}#/en/build/goal/${await encodeDraft(draft)}`);
  const crumbs = page.getByRole('navigation', { name: en('site.build.steps') });
  await expect(crumbs.getByRole('link', { name: startsWith(en('site.build.step.goal')) })).toContainText(en('site.build.needs_answer'));
  await expect(page.getByRole('radio', { name: startsWith(en('site.build.goal.ending.stack')) })).toBeDisabled();
  await page.getByRole('radio', { name: startsWith(en('site.build.goal.kind.pass')) }).check();
  await expect(crumbs.getByRole('link', { name: startsWith(en('site.build.step.goal')) })).not.toContainText(en('site.build.needs_answer'));
  await page.getByRole('checkbox', { name: en('site.build.goal.expect.on') }).check();
  await page.getByRole('radio', { name: en('site.build.goal.expect.no') }).check();
  await page.getByLabel(en('site.build.goal.expect.rule')).fill('R-TURN-09');
  await expect.poll(async () => buildPayload(await draftOf(page)).expect).toEqual({ allowed: false, rule: 'R-TURN-09' });
  await page.getByRole('button', { name: en('site.build.next') }).click();
  const answer = page.locator('.answer');
  await expect(answer.getByRole('heading', { name: en('site.check.refused') })).toBeVisible();
  await expect(answer.getByRole('link', { name: 'R-TURN-09' })).toBeVisible();
  await expect(answer).toContainText(en('site.check.matches'));
});

// A living seat's damage at or above its HP marks Players' cards (26.9
// task 6). Isaac's HP stat is 2 (b2.json); a link may hold 2 damage, as
// a new character with less HP leaves it.
test("a living seat's damage at or above its HP marks Players' cards", async ({ page }) => {
  const draft: Draft = { players: 2, seats: [{ character: 'isaac', damage: 2 }, { character: 'maggy' }] };
  const crumbs = page.getByRole('navigation', { name: en('site.build.steps') });
  await page.goto(`${site}#/en/build/stage/${await encodeDraft(draft)}`);
  await expect(crumbs.getByRole('link', { name: startsWith(en('site.build.step.cards')) })).toContainText(en('site.build.needs_answer'));
  await crumbs.getByRole('link', { name: startsWith(en('site.build.step.cards')) }).click();
  await expect(page.getByText(en('site.build.cards.damage_over', { players: '1' }))).toBeVisible();
  await page.getByRole('checkbox', { name: en('site.build.cards.dead') }).check();
  await expect(crumbs.getByRole('link', { name: startsWith(en('site.build.step.cards')) })).not.toContainText(en('site.build.needs_answer'));
});

test('the stack, goal and review steps fit a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const draft: Draft = {
    players: 2,
    seats: [{ character: 'isaac', items: ['lucky_foot'], deactivated: ['lucky_foot'] }, { character: 'maggy' }],
    active: 0,
    stack: [
      { kind: 'roll', owner: 0, roll: 2 },
      { kind: 'play', owner: 0, card: 'bomb', choices: ['player 2 (maggy)'] },
      { kind: 'activate', owner: 0, card: 'lucky_foot', choices: ['ask.roll_of 2'] },
    ],
    goal: { title: 'Which resolves first?', kind: 'pass', choices: ['2'], expect: true, after: [{ player: 1, field: 'damage', value: 1 }] },
  };
  const data = await encodeDraft(draft);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  for (const step of ['stack', 'goal', 'review'] as const) {
    await page.goto(`${site}#/en/build/${step}/${data}`);
    await expect(page.getByRole('heading', { name: en(`site.build.step.${step}`), level: 2 })).toBeVisible();
    if (step === 'review') {
      await expect(page.locator('.answer').getByRole('heading', { name: en('site.check.allowed') })).toBeVisible();
    }
    expect(await fits()).toBe(true);
    await shot(page, `site-build-${step}-phone`);
  }
});

// The step-by-step stack (26.10, ADR 039): the link holds the payload
// and the moves; each move is a history entry. Expected values come
// from the card texts and rules named next to each check.
const stackExample = JSON.parse(readFileSync(join(root, 'internal', 'website', 'testdata', 'stacked-bomb-and-lucky-foot.json'), 'utf8')) as Record<string, unknown>;

async function stackLink(payload: Record<string, unknown>, moves: StackData['moves'] = []): Promise<string> {
  return `${site}#/en/stack/${await encodeStackData({ payload, moves })}`;
}

async function stackDataOfPage(page: Page): Promise<StackData> {
  const m = /#\/en\/stack\/([A-Za-z0-9_-]+)$/.exec(page.url());
  expect(m, page.url()).not.toBeNull();
  return decodeStackData(m?.[1] ?? '');
}

function stackParts(page: Page) {
  const now = page.getByRole('region', { name: en('site.stack.title') });
  const act = page.getByRole('region', { name: en('site.stack.act') });
  return {
    items: now.getByRole('listitem'),
    act,
    resolve: act.getByRole('button', { name: en('site.stack.resolve') }),
    pass: act.getByRole('button', { name: en('site.stack.pass'), exact: true }),
    back: act.getByRole('button', { name: en('site.stack.back') }),
    startOver: act.getByRole('button', { name: en('site.stack.start_over') }),
    moves: page.getByRole('region', { name: en('site.stack.moves') }),
    players: page.getByRole('region', { name: en('site.stack.players') }),
  };
}

// damageOf reads a player's damage from the players' table.
async function damageOf(page: Page, row: number): Promise<string> {
  return (await stackParts(page).players.getByRole('row').nth(row + 1).getByRole('cell').nth(3).textContent()) ?? '';
}

test('a three-item stack resolves step by step and back; a reload keeps it', async ({ page }) => {
  const s = stackParts(page);
  // A link with no seed gets one, and the address keeps it (ADR 039, 1.4).
  await page.goto(await stackLink(stackExample));
  await expect(s.items).toHaveCount(3);
  await expect.poll(async () => typeof (await stackDataOfPage(page)).payload.seed).toBe('number');
  const seed = (await stackDataOfPage(page)).payload.seed;
  // Top first: Lucky Foot went on last (R-STACK-02); its owner holds
  // priority (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Priority).
  await expect(s.items.first()).toContainText('Lucky Foot');
  await expect(s.items.nth(1)).toContainText('Bomb!');
  await expect(s.items.nth(2)).toContainText(en('site.stack.rolled', { n: 2 }));
  await expect(s.act).toContainText(en('site.stack.priority', { player: en('site.stack.player', { n: 1, character: 'Isaac' }) }));
  await expect(s.back).toBeDisabled();

  // Lucky Foot resolves (R-STACK-03) and asks how much: "up to 2".
  await s.resolve.click();
  await expect(s.act).toContainText(en('site.stack.question', { player: en('site.stack.player', { n: 1, character: 'Isaac' }) }));
  await expect(s.resolve).toBeDisabled();
  await s.act.getByRole('button', { name: '2', exact: true }).click();
  // The roll of 2 is a 4 (Lucky Foot); Bomb! is on top.
  await expect(s.items).toHaveCount(2);
  await expect(s.items.first()).toContainText('Bomb!');
  await expect(s.items.nth(1)).toContainText(en('site.stack.rolled', { n: 4 }));
  // Each move says what happened, with the rule of each event.
  await expect(s.moves.getByRole('link', { name: 'R-STACK-03' }).first()).toHaveAttribute('href', '#/en/rules/R-STACK-03');

  // Bomb! deals 1 damage to Maggy: the damage goes on the stack and is
  // marked when it resolves (R-MECH-15).
  await s.resolve.click();
  await expect(s.items.first()).toContainText(en('site.stack.kind.damage'));
  await expect.poll(() => damageOf(page, 1)).toBe('0');
  await s.resolve.click();
  await expect(s.items).toHaveCount(1);
  await expect.poll(() => damageOf(page, 1)).toBe('1');
  await shot(page, 'site-stack');
  await s.resolve.click();
  await expect(s.items).toHaveCount(0);
  await expect(page.getByText(en('site.stack.none'), { exact: true })).toBeVisible();
  // An empty stack: Resolve is off, Pass stays (ADR 039, 6.7).
  await expect(s.resolve).toBeDisabled();
  await expect(s.pass).toBeEnabled();
  expect((await stackDataOfPage(page)).moves).toEqual([{ kind: 'resolve' }, { kind: 'choose', choices: ['2'] }, { kind: 'resolve' }, { kind: 'resolve' }, { kind: 'resolve' }]);

  // The browser's back drops the last move: the roll is there again.
  await page.goBack();
  await expect(s.items).toHaveCount(1);
  await expect(s.items.first()).toContainText(en('site.stack.rolled', { n: 4 }));
  // The page's Back drops one more: the damage waits.
  await s.back.click();
  await expect(s.items).toHaveCount(2);
  await expect(s.items.first()).toContainText(en('site.stack.kind.damage'));
  expect((await stackDataOfPage(page)).moves).toEqual([{ kind: 'resolve' }, { kind: 'choose', choices: ['2'] }, { kind: 'resolve' }]);

  // A reload keeps the moves and the seed.
  await page.reload();
  await expect(s.items).toHaveCount(2);
  await expect(s.items.first()).toContainText(en('site.stack.kind.damage'));
  expect((await stackDataOfPage(page)).payload.seed).toBe(seed);

  await s.startOver.click();
  await expect(s.items).toHaveCount(3);
  expect((await stackDataOfPage(page)).moves).toEqual([]);
});

test('a response goes on the stack between two steps; a refused one changes nothing', async ({ page }) => {
  const s = stackParts(page);
  const setup = stackExample.setup as { players: Record<string, unknown>[] };
  const payload = { ...stackExample, seed: 5, setup: { ...setup, players: [{ ...setup.players[0], hand: ['a_penny'] }, { ...setup.players[1], hand: ['two_cents'] }] } };
  await page.goto(await stackLink(payload, [{ kind: 'resolve' }, { kind: 'choose', choices: ['2'] }]));
  await expect(s.items).toHaveCount(2);

  // Isaac, the active player, has priority and a loot play (R-TURN-05,
  // R-CARD-08): A Penny! goes on top of Bomb!.
  const response = page.getByRole('region', { name: en('site.stack.response') });
  await expect(response).toContainText(en('site.stack.response_hint', { player: en('site.stack.player', { n: 1, character: 'Isaac' }) }));
  await response.getByRole('combobox', { name: en('site.build.goal.card') }).selectOption({ label: 'A Penny!' });
  await response.getByRole('button', { name: en('site.stack.add') }).click();
  await expect(s.items).toHaveCount(3);
  await expect(s.items.first()).toContainText('A Penny!');
  await s.resolve.click();
  // "Gain 1¢" (A Penny!).
  await expect(s.items.first()).toContainText('Bomb!');
  await expect(s.players.getByRole('row').nth(1).getByRole('cell').nth(1)).toHaveText('1');

  // Isaac passes once: Maggy is next (R-PRIO-03). She has no loot play
  // on Isaac's turn (R-TURN-05, R-CARD-08).
  await s.pass.click();
  await expect(response).toContainText(en('site.stack.response_hint', { player: en('site.stack.player', { n: 2, character: 'Maggy' }) }));
  await response.getByRole('combobox', { name: en('site.build.goal.card') }).selectOption({ label: '2 Cents!' });
  await response.getByRole('button', { name: en('site.stack.add') }).click();
  const refused = s.moves.getByRole('listitem').filter({ hasText: en('site.stack.refused') });
  await expect(refused).toHaveCount(1);
  await expect(refused.getByRole('link', { name: 'R-CARD-08' })).toHaveAttribute('href', '#/en/rules/R-CARD-08');
  await expect(s.items).toHaveCount(2);
  await expect(s.items.first()).toContainText('Bomb!');
  await expect(s.players.getByRole('row').nth(2).getByRole('cell').nth(5)).toHaveText('1');
  await shot(page, 'site-stack-response');
});

test('a move the engine cannot make stays out of the link; the stack view fits a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const s = stackParts(page);
  // No link: the view offers the example.
  await page.goto(`${site}#/en/stack`);
  await page.getByRole('button', { name: en('site.stack.example') }).click();
  await expect(s.items).toHaveCount(3);
  await s.resolve.click();
  await expect(s.act.getByRole('button', { name: '2', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, 'site-stack-phone');

  // A response's choice with no question to answer: the engine says why
  // and the link keeps its moves.
  const setup = stackExample.setup as { players: Record<string, unknown>[] };
  await page.goto(await stackLink({ ...stackExample, seed: 3, setup: { ...setup, players: [{ ...setup.players[0], hand: ['a_penny'] }, setup.players[1]] } }));
  await expect(s.items).toHaveCount(3);
  const response = page.getByRole('region', { name: en('site.stack.response') });
  await response.getByRole('combobox', { name: en('site.build.goal.card') }).selectOption({ label: 'A Penny!' });
  await response.getByRole('button', { name: en('site.build.choices.add') }).click();
  await response.getByRole('combobox', { name: en('site.build.choices.choice', { n: 1 }) }).fill('bomb');
  await response.getByRole('button', { name: en('site.stack.add') }).click();
  await expect(page.getByRole('alert')).toContainText('left: no question is open');
  expect((await stackDataOfPage(page)).moves).toEqual([]);
  await expect(s.items).toHaveCount(3);

  // Back to the example with its one move: the error was not about it.
  await page.goBack();
  await expect(s.act.getByRole('button', { name: '2', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

// Website behavior (37.8): one test per finding of the review.

const penny = 'Can a non-active player play loot';
const box = (page: Page) => page.getByRole('textbox', { name: en('site.check.payload') });
const menu = (page: Page, key: string) => page.locator('.site-header nav').getByRole('link', { name: en(key), exact: true });

test('text typed while the engine loads stays (FR-100)', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/site.wasm.gz', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`${site}#/en/check`);
  await page.getByRole('button', { name: penny }).click();
  await expect(page).toHaveURL(/#\/en\/check\/[A-Za-z0-9_-]+$/);
  await box(page).fill('MY OWN TEXT');
  release();
  // The answer of the example: the engine is ready and has drawn.
  await expectRefusal(page);
  await expect(box(page)).toHaveValue('MY OWN TEXT');
});

test('the menu empties a wizard whose draft the page itself put into the address (FR-100)', async ({ page }) => {
  await page.goto(`${site}#/en/build/players`);
  await expect(page.locator('.version')).toBeVisible({ timeout: 30_000 });
  const four = page.getByRole('radio', { name: en('site.build.players.option', { n: 4 }) });
  await four.check();
  await expect.poll(async () => (await draftOf(page)).players).toBe(4);
  await menu(page, 'site.nav.build').click();
  await expect(page).toHaveURL(/#\/en\/build\/players$/);
  await expect(four).not.toBeChecked();
});

test('a failed load offers Retry, with no waiting note beside the error (FR-101)', async ({ page }) => {
  let broken = true;
  await page.route('**/site.wasm.gz', (route) => (broken ? route.abort() : route.continue()));
  const alert = page.getByRole('alert');
  const seats = [{ character: 'isaac' }, { character: 'maggy' }];
  const draft = await encodeDraft({ players: 2, seats });
  // Every view that waits for the engine, and its note.
  const views: [string, string][] = [
    [await stackLink(stackExample), 'site.stack.waiting'],
    ...['characters', 'cards', 'table', 'stack', 'goal', 'review'].map((step): [string, string] => [`${site}#/en/build/${step}/${draft}`, 'site.build.loading']),
    [await checkLink('loot-needs-a-loot-play.json'), 'site.check.waiting'],
  ];
  for (const [url, note] of views) {
    await page.goto(url);
    await expect(alert).toBeVisible();
    // The view has read its link: it shows what the link holds.
    if (url.includes('/check/')) {
      await expect(box(page)).toHaveValue(/a_penny/);
    } else if (url.includes('/build/')) {
      await expect(page.locator('.crumbs').getByRole('link')).toHaveCount(8);
    }
    await expect(page.getByText(en(note)), url).toHaveCount(0);
  }
  broken = false;
  await alert.getByRole('button', { name: en('site.load.retry') }).click();
  await expectRefusal(page);
  await expect(alert).toHaveCount(0);
});

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

test('a rule link always scrolls; Back returns to the reading place (FR-102)', async ({ page }) => {
  await page.goto(`${site}#/en/rules`);
  const topic = page.locator('.topics a').nth(6);
  const rule = page.locator(`#rule-${(await topic.getAttribute('href'))?.split('/').pop() ?? ''}`);
  await topic.click();
  await expect(rule).toBeInViewport();

  // The same link again, from the top.
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await expect(rule).not.toBeInViewport();
  await topic.click();
  await expect(rule).toBeInViewport();

  // Read on, then follow a rule link in the text and go back.
  const ref = page.locator('.topic a.rule-ref').nth(20);
  await ref.scrollIntoViewIfNeeded();
  const reading = await scrollY(page);
  await ref.click();
  await expect.poll(() => scrollY(page)).not.toBe(reading);
  await page.goBack();
  await expect.poll(() => scrollY(page)).toBe(reading);

  // Also from another view, whose page is much shorter. By address: the
  // menu is at the top of the page, and going there moves the place.
  await page.evaluate(() => {
    window.location.hash = '#/en/check';
  });
  await expect(box(page)).toBeVisible();
  await page.goBack();
  await expect.poll(() => scrollY(page)).toBe(reading);

  // The menu's Rules link opens the page from the top.
  await menu(page, 'site.nav.rules').click();
  await expect.poll(() => scrollY(page)).toBe(0);
});

test('a wizard step starts at its heading (FR-103)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  const seats = [{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }, { character: 'judas' }];
  await page.goto(`${site}#/en/build/characters/${await encodeDraft({ players: 4, seats })}`);
  await expect(page.locator('.version')).toBeVisible({ timeout: 30_000 });
  // The first step shown leaves the page at its top.
  expect(await scrollY(page)).toBe(0);
  const startsAt = async (key: string) => {
    const heading = page.getByRole('heading', { name: en(key), level: 2 });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport({ ratio: 1 });
  };
  await page.getByRole('button', { name: en('site.build.next') }).click();
  await startsAt('site.build.step.stage');
  await page.getByRole('button', { name: en('site.build.back') }).click();
  await startsAt('site.build.step.characters');
});

test('notes about an earlier situation go (FR-104)', async ({ page }) => {
  const bad = page.getByText(en('site.check.bad_link'));
  await page.goto(`${site}#/en/check/abc`);
  await expect(bad).toBeVisible();
  await page.getByRole('button', { name: penny }).click();
  await expectRefusal(page);
  await expect(bad).toHaveCount(0);

  // A copied link belongs to the text it was made from.
  const link = page.getByRole('textbox', { name: en('site.check.link') });
  await page.getByRole('button', { name: en('site.check.copy_link') }).click();
  await expect(link).toBeVisible();
  await box(page).fill('{}');
  await expect(link).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveCount(0);

  // A broken link has no answer; the answer of the one before goes.
  await page.goto(`${site}#/en/check/abc`);
  await expect(bad).toBeVisible();
  await expect(page.locator('.answer')).toHaveCount(0);

  // The menu's Check link opens an empty check page.
  await page.getByRole('button', { name: penny }).click();
  await expectRefusal(page);
  await expect(page).not.toHaveURL(/abc$/);
  await menu(page, 'site.nav.check').click();
  await expect(box(page)).toHaveValue('');
  await expect(page.locator('.answer')).toHaveCount(0);

  // The wizard says its link was broken until the first answer.
  await page.goto(`${site}#/en/build/players/abc`);
  const badBuild = page.getByText(en('site.build.bad_link'));
  await expect(badBuild).toBeVisible();
  await page.getByRole('radio', { name: en('site.build.players.option', { n: 2 }) }).check();
  await expect(badBuild).toHaveCount(0);
});

test('a link that unpacks to more than 1 MB counts as broken (FR-105)', async ({ page }) => {
  await page.goto(`${site}#/en/check/${await encodePayload(' '.repeat(maxLinkData + 1))}`);
  await expect(page.getByText(en('site.check.bad_link'))).toBeVisible();
  await expect(box(page)).toHaveValue('');
});

// contrast is the WCAG 2 contrast of an element's text on its own
// background; both are plain rgb() colors.
async function contrast(page: Page, selector: string): Promise<number> {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const light = (color: string) => {
        const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).map((n) => {
          const v = Number(n) / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const style = getComputedStyle(el);
      const [a, b] = [light(style.color), light(style.backgroundColor)];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
}

test('filled buttons are readable in both themes; the page names the language it shows (FR-108)', async ({ page }) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto(`${site}#/en/build/players/${await encodeDraft({ players: 2 })}`);
    await expect(page.locator('.crumbs a[aria-current="step"]')).toBeVisible();
    // WCAG 2.2, 1.4.3: 4.5 to 1 for normal text.
    for (const filled of ['button.primary', '.crumbs a[aria-current="step"]']) {
      expect(await contrast(page, filled), `${filled}, ${colorScheme}`).toBeGreaterThanOrEqual(4.5);
    }
  }
  const lang = () => page.evaluate(() => document.documentElement.lang);
  await page.goto(`${site}#/ru/rules`);
  await expect.poll(lang).toBe('ru');
  // No language file for xx: the page shows English (or the browser's).
  await page.goto(`${site}#/xx/rules`);
  await expect(page.getByRole('heading', { name: en('site.rules.title'), level: 1 })).toBeVisible();
  await expect.poll(lang).toBe('en');
});

// FR-107: two copies in one list are two rows, by their place. Remove
// takes one card, as on the Players' cards step (26.7). No b2 item has
// two copies, so only a link made by hand holds them.
test('two copies of an item are two rows; Remove takes one (FR-107)', async ({ page }) => {
  const twice: Draft = { players: 2, seats: [{ character: 'isaac', items: ['the_d6', 'the_d6', 'boomerang'], eternal: ['the_d6'] }, { character: 'maggy' }] };
  await page.goto(`${site}#/en/build/characters/${await encodeDraft(twice)}`);
  const items = page.getByRole('list', { name: en('site.build.items.title', { n: 1 }) });
  const remove = items.getByRole('button', { name: en('site.build.items.remove', { card: 'The D6' }) });
  await expect(items.getByRole('listitem')).toContainText(['The D6', 'The D6', 'Boomerang']);
  await remove.first().click();
  await expect.poll(async () => (await draftOf(page)).seats?.[0]).toEqual({ character: 'isaac', items: ['the_d6', 'boomerang'], eternal: ['the_d6'] });
  await expect(items.getByRole('listitem')).toContainText(['The D6', 'Boomerang']);
  await remove.click();
  await expect.poll(async () => (await draftOf(page)).seats?.[0]).toEqual({ character: 'isaac', items: ['boomerang'] });
  await expect(items.getByRole('listitem')).toContainText(['Boomerang']);
});

// The same mistake in the list of differences: a check written twice
// gives the same line twice.
test('no line of an earlier answer stays among the differences (FR-107)', async ({ page }) => {
  const penny = JSON.parse(readFileSync(join(root, 'internal', 'website', 'testdata', 'penny-gives-a-cent.json'), 'utf8')) as object;
  const expecting = (...cents: number[]) => JSON.stringify({ ...penny, expect: { allowed: true, after: cents.map((n) => ({ player: 0, cents: n })) } });
  await page.goto(`${site}#/en/check/${await encodePayload(expecting(50, 50))}`);
  const lines = page.locator('.expect').getByRole('listitem');
  await expect(lines).toHaveCount(2);
  await page.getByLabel(en('site.check.payload')).fill(expecting(60));
  await page.getByRole('button', { name: en('site.check.run'), exact: true }).click();
  // One check, so one difference.
  await expect(lines.filter({ hasText: '60' })).toHaveCount(1);
  await expect(lines).toHaveCount(1);
});

test('a page that cannot be drawn says so, and reloads (37.6, FR-11)', async ({ page }) => {
  // The fault: the first load cannot listen to the address.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('broken')) {
      return;
    }
    sessionStorage.setItem('broken', '1');
    const listen = window.addEventListener.bind(window);
    window.addEventListener = (type: string, ...rest: [EventListenerOrEventListenerObject]) => {
      if (type === 'hashchange') {
        throw new Error('injected');
      }
      listen(type, ...rest);
    };
  });
  await page.goto(`${site}#/en/rules`);
  await expect(page.getByRole('alert')).toContainText(en('site.crash.text', { error: 'Error: injected' }));
  await page.getByRole('button', { name: en('site.crash.reload') }).click();
  await expect(page.locator('.site-header nav')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
