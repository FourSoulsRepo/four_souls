// The rules website (12.2, ADR 026): the page make site builds, served
// by vite preview (playwright.config.ts). A check link shows the
// engine's answer with its rule; the rule link opens the rules text.
// Its lines are English: the site picks its language from the link,
// and a built page has no qps (LOCALE runs keep English here).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { buildPayload, decodeDraft, encodeDraft, type Draft } from '../../frontend/src/site/draft';
import { compact, encodePayload } from '../../frontend/src/site/link';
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

test.skip(!built, 'the rules website is not built: run make site (make e2e does)');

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
// them. make site TAGS=cardimages has them; then a card's event shows
// its thumbnail. A plain make site has none and shows no picture.
test('the footer says whether cards have images; an event shows its thumbnail', async ({ page }) => {
  await page.goto(await checkLink('penny-gives-a-cent.json'));
  await expect(page.locator('.answer').getByRole('heading', { name: en('site.check.allowed') })).toBeVisible();
  const footer = page.locator('.site-footer .images');
  await expect(footer).toHaveText(new RegExp(`^(${en('site.footer.images')}|${en('site.footer.no_images')})$`));
  const images = (await footer.textContent()) === en('site.footer.images');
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
    const engine = (globalThis as unknown as { fourSouls: { check(payload: string): string } }).fourSouls;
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
    const engine = (globalThis as unknown as { fourSouls: { check(payload: string): string } }).fourSouls;
    return JSON.parse(engine.check(p)) as CheckAnswer;
  }, JSON.stringify(payload));
}

// The Stage step (26.6, ADR 038 item 8.3): the active player and the
// turn's window. Each window's payload is the wiki Situation-payload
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
// Situation-payload Fields name it, and the engine accepts it.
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

  // The wiki Situation-payload Fields: lists of refs, numbers, dead,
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
  await expect.poll(async () => (await players())?.[0].deactivated).toBeUndefined();
  expect((await draftOf(page)).seats?.[0].deactivated).toEqual(['boomerang']);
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
  await expect.poll(async () => (await draftOf(page)).seats?.[0].damage).toBe(1);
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
// Situation-payload Fields name it, and the engine accepts it.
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

  // Damage leaves a monster at least 1 HP (wiki Situation-payload,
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

  // The wiki Situation-payload Fields: slot lists of refs, damage by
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
