// The rules website (12.2, ADR 026): the page make site builds, served
// by vite preview (playwright.config.ts). A check link shows the
// engine's answer with its rule; the rule link opens the rules text.
// Its lines are English: the site picks its language from the link,
// and a built page has no qps (LOCALE runs keep English here).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { decodeDraft, encodeDraft, type Draft } from '../../frontend/src/site/draft';
import { compact, encodePayload } from '../../frontend/src/site/link';
import { expect, test } from './fixtures';
import { sitePort } from './ports';
import { shot } from './shot';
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
// The Players step is the only one built; seat 4's character comes in
// the link, since the Characters step (26.5) is not built yet.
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
  await expect(page.getByText(en('site.build.later'))).toBeVisible();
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
