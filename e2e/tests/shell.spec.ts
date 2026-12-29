// App shell (7.2): splash, main menu, settings.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { frameEvery } from './frames';
import { backToMenu, openHost } from './menu';
import { realAssets, shot } from './shot';
import { tr } from './locale';

test('splash shows the fan-game notice, then the menu', async ({ page }) => {
  await realAssets(page);
  await page.goto('/?fake');
  await expect(page.getByText('Four Souls is an unofficial')).toBeVisible();
  await shot(page, 'splash');
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
  await expect(page.getByText(tr('menu.versions', { app: 'demo', engine: 'demo' }))).toBeVisible();
  await shot(page, 'menu');
});

// Any key or mouse button skips the notice (19.251). The notice stays
// 5 s (L-01). The page's time stands still here until the test lets it
// go, so a menu without that came from the skip.
const notice = 'Four Souls is an unofficial';

async function openNotice(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto('/?fake');
  await expect(page.getByText(notice)).toBeVisible();
}

test('a key skips the notice, and the next screen shows once (19.251)', async ({ page }) => {
  await openNotice(page);
  await page.keyboard.press('a');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(page.getByRole('combobox', { name: tr('settings.mat') })).toBeVisible();
  // Past the notice's 5 s: its timer must not show the menu again (task 2).
  await page.clock.runFor(6000);
  await expect(page.getByRole('combobox', { name: tr('settings.mat') })).toBeVisible();
});

for (const button of ['left', 'right', 'middle'] as const) {
  test(`a ${button} click skips the notice (19.251)`, async ({ page }) => {
    await openNotice(page);
    await page.getByText(notice).click({ button });
    await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
  });
}

// A link opens and does not skip (19.251, Decision 2), nor does a held
// key's repeat (Decision 3): the menu comes by the 5 s timer, not before.
test('a link in the notice, or a held key, does not skip it (19.251)', async ({ page }) => {
  await openNotice(page);
  await page.getByRole('link', { name: 'Edmund McMillen' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { fakeBrowsed: string[] }).fakeBrowsed)).toEqual(['https://foursouls.com']);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', repeat: true })));
  await page.clock.runFor(4900);
  await expect(page.getByText(notice)).toBeVisible();
  await page.clock.runFor(200);
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
});

// The menu buttons stay put once they show: a title that changed size
// after the menu showed moved them, and a quick click hit the wrong
// button (19.49). Without the images the banner fails to load; with
// them it loads, and the game font changes the buttons' size (19.118).
// A move counts only once the button shows; it is watched for 2 s from
// then, as a busy run may show the menu late (18.24).
test('the menu buttons never move after they show (19.49)', async ({ page }) => {
  await page.addInitScript((settings) => {
    const w = window as unknown as { ys: number[] };
    w.ys = [];
    let shown: number | null = null;
    const frame = () => {
      const b = [...document.querySelectorAll('nav button')].find((x) => x.textContent === settings);
      if (b?.checkVisibility({ visibilityProperty: true })) {
        shown ??= performance.now();
        const y = b.getBoundingClientRect().y;
        if (w.ys.at(-1) !== y) {
          w.ys.push(y);
        }
      }
      if (shown === null || performance.now() - shown < 2000) {
        requestAnimationFrame(frame);
      }
    };
    requestAnimationFrame(frame);
  }, tr('menu.settings'));
  await page.goto('/?fake&nosplash');
  await expect(page.getByRole('button', { name: tr('menu.settings') })).toBeVisible();
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => (window as unknown as { ys: number[] }).ys)).toHaveLength(1);
});

test('Exit is the last menu button and closes the app (15.79)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await expect(page.getByRole('navigation').getByRole('button')).toHaveText([tr('menu.play'), tr('menu.records'), tr('menu.settings'), tr('menu.update'), tr('menu.exit')]);
  const quit = () => page.evaluate(() => (window as unknown as { fakeQuit: boolean }).fakeQuit);
  expect(await quit()).toBe(false);
  await page.getByRole('button', { name: tr('menu.exit') }).click();
  expect(await quit()).toBe(true);
});

test('titles and menu buttons use the game fonts (15.40)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  // WebKit drops the quotes around family names; Chromium keeps them.
  const family = (el: Locator) => el.evaluate((e) => getComputedStyle(e).fontFamily.replace(/"/g, ''));
  // Without the font files the faces fail to load, and the system font
  // at the end of each stack shows instead.
  const title = page.getByRole('heading', { name: tr('app.title') });
  await expect.poll(() => family(title)).toMatch(/^Four Souls Cyrillic, -apple-system/);
  const button = page.getByRole('button', { name: tr('menu.play'), exact: true });
  await expect.poll(() => family(button)).toMatch(/^Four Souls Title, Four Souls Cyrillic, -apple-system/);
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect.poll(() => family(page.getByRole('heading', { name: tr('settings.title') }))).toMatch(/^Four Souls Cyrillic,/);
});

test('the menu shows the banner, or the text title without it (15.41)', async ({ page }) => {
  const banner = page.getByRole('heading', { name: tr('app.title') }).locator('img');
  // Served, the banner image is the title.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="#a33"/></svg>';
  await page.route('**/cardimg/assets/banner.webp', (route) => route.fulfill({ body: svg, contentType: 'image/svg+xml' }));
  await page.goto('/?fake&nosplash');
  await expect(banner).toHaveAttribute('src', '/cardimg/assets/banner.webp');
  await expect(banner).toBeVisible();
  // Failing to load, as without the images, the text title shows.
  await page.unroute('**/cardimg/assets/banner.webp');
  await page.route('**/cardimg/assets/banner.webp', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('heading', { name: tr('app.title') })).toHaveText(tr('app.title'));
  await expect(banner).toHaveCount(0);
});

test('nickname survives a restart', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await page.getByLabel(tr('settings.nickname')).fill('  Ann  ');
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(page.getByRole('status')).toHaveText(tr('settings.saved'));
  await expect(page.getByLabel(tr('settings.nickname'))).toHaveValue('Ann');
  await shot(page, 'settings');

  await page.reload();
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(page.getByLabel(tr('settings.nickname'))).toHaveValue('Ann');
});

test('a bad nickname shows why', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await page.getByLabel(tr('settings.nickname')).fill('x'.repeat(21));
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(page.getByRole('status')).toHaveText('nickname must be 1–20 characters');
  await page.getByRole('button', { name: tr('settings.back') }).click();
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
});

test('the menus drift on the night sky, still with animations off (15.42)', async ({ page }) => {
  // The sky is a decoration with no role; its layers are found by class.
  const layers = page.locator('.sky .sky-layer');
  const transform = () => layers.last().evaluate((e) => getComputedStyle(e).transform);
  // Good frame times: a slow machine holds the sky still (sky.spec.ts).
  await frameEvery(page, 16);
  await page.goto('/?fake&nosplash');
  // The sky, then five star layers, behind the menu and moving.
  await expect(layers).toHaveCount(6);
  const start = await transform();
  await expect.poll(transform).not.toBe(start);
  // The menu draws over it, and clicks reach its buttons.
  await openHost(page);
  await expect(page.getByRole('heading', { name: tr('host.title_host') })).toBeVisible();
  await expect(layers).toHaveCount(6);
  // Animations off: the sky stands still.
  await backToMenu(page);
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await page.getByLabel(tr('settings.animations')).selectOption('off');
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(layers.last()).toHaveCSS('animation-name', 'none');
});

// Play opens its group in place, under itself (M-06): the buttons above
// stay put, the ones below slide down. Learn to play is on (30.4).
test('Play opens LAN, Online and Learn to play in place (15.96)', async ({ page }) => {
  await realAssets(page);
  await page.goto('/?fake&nosplash');
  const play = page.getByRole('button', { name: tr('menu.play'), exact: true });
  const settings = page.getByRole('button', { name: tr('menu.settings') });
  const group = page.getByRole('group', { name: tr('menu.play') });
  await expect(play).toHaveAttribute('aria-expanded', 'false');
  await expect(group).toHaveCount(0);
  const top = (l: typeof play) => l.evaluate((e) => e.getBoundingClientRect().top);
  // A hovered button lifts; the pointer leaves after each click. The
  // banner loads first in screenshots, so the menu has settled.
  await page.waitForLoadState('networkidle');
  const playTop = await top(play);
  const settingsTop = await top(settings);

  await play.click();
  await page.mouse.move(1, 1);
  await expect(play).toHaveAttribute('aria-expanded', 'true');
  await expect(group.getByRole('button')).toHaveText([tr('menu.lan'), tr('menu.online'), tr('menu.learn')]);
  await expect(group.getByRole('button', { name: tr('menu.learn') })).toBeEnabled();
  await expect(page.getByRole('button', { name: tr('menu.records'), exact: true })).toBeEnabled();
  // Settings slides down by the group: three buttons and their gaps.
  const row = await group.getByRole('button', { name: tr('menu.lan') }).evaluate((e) => (e as HTMLElement).offsetHeight + 12);
  await expect.poll(() => top(settings)).toBeCloseTo(settingsTop + 3 * row, 0);
  await expect.poll(() => top(play)).toBe(playTop);
  await shot(page, 'menu-play');

  // A second click closes it, and so does Esc.
  await play.click();
  await page.mouse.move(1, 1);
  await expect(group).toHaveCount(0);
  await expect.poll(() => top(settings)).toBe(settingsTop);
  await play.click();
  await page.mouse.move(1, 1);
  await expect(group).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(group).toHaveCount(0);
  await expect.poll(() => top(play)).toBe(playTop);
});

// Back from a Play screen finds the group still open.
test('the Play group stays open on the way back (15.96)', async ({ page }) => {
  await page.goto('/?fake&nosplash&anim=off');
  await page.getByRole('button', { name: tr('menu.play'), exact: true }).click();
  await page.getByRole('button', { name: tr('menu.online'), exact: true }).click();
  await page.getByRole('button', { name: tr('lobby.back') }).click();
  await expect(page.getByRole('group', { name: tr('menu.play') })).toBeVisible();
});

// A focus, or a script, scrolls what it wants to see into view. The Play
// group hid its buttons with overflow: hidden as it opened, so it scrolled,
// then slid back under the pointer, and a click between two buttons was
// lost (19.316).
test('the Play group never scrolls as it opens, so its buttons stay under the pointer (19.316)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
  const seen = await page.evaluate(
    async ({ play, learn }) => {
      const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === name);
      const frame = () => new Promise(requestAnimationFrame);
      button(play)?.click();
      while (!button(learn)) {
        await frame();
      }
      const group = document.querySelector('.menu-group');
      const out = { scroll: 0, grew: false };
      const first = group?.clientHeight ?? 0;
      for (let i = 0; i < 40; i++) {
        button(learn)?.focus();
        out.scroll = Math.max(out.scroll, group?.scrollTop ?? 0);
        await frame();
      }
      out.grew = (group?.clientHeight ?? 0) > first;
      return out;
    },
    { play: tr('menu.play'), learn: tr('menu.learn') },
  );
  expect(seen).toEqual({ scroll: 0, grew: true });
});
