// One look for every button (37.30): the owner, 2026-12-28: every button
// sinks when pressed and rises on hover, in one way; every disabled one
// looks the same; the gold focus ring on the table as in the menus. So
// each button is compared with one of the main menu. The exceptions, and
// why: frontend/src/buttons.test.ts and Client.md, "Looks".
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { tr, trRe } from './locale';
import { host, live, show, windows } from './windowCases';

test.setTimeout(120_000);

// Look is what the shared rules draw on a button, by state.
interface Look {
  hover: string;
  press: string;
  disabled: string;
  focus: string;
}

// still makes every look show at once, and lets no click through: a test
// presses a button and lets it go without using it.
async function still(page: Page): Promise<void> {
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
  await page.evaluate(() => {
    for (const kind of ['click', 'submit']) {
      window.addEventListener(
        kind,
        (e) => {
          if (document.documentElement.dataset.still !== undefined) {
            e.stopImmediatePropagation();
            e.preventDefault();
          }
        },
        true,
      );
    }
  });
}

// looksOf reads the look of every enabled button the pointer reaches, by
// its classes and words, and what is wrong with its focus ring: hidden by
// a parent that clips, or shown after a click.
async function looksOf(page: Page, under = 'body'): Promise<{ looks: Map<string, Look>; faults: string[] }> {
  const looks = new Map<string, Look>();
  const faults: string[] = [];
  await page.evaluate((under) => {
    document.documentElement.dataset.still = '';
    let i = 0;
    for (const b of document.querySelectorAll<HTMLButtonElement>(`${under} button:enabled:not([aria-disabled="true"])`)) {
      const r = b.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (top && b.contains(top)) {
        b.dataset.probe = String(i++);
      }
    }
  }, under);
  const all = page.locator('button[data-probe]');
  for (const b of await all.all()) {
    const name = await b.evaluate((el) => `${el.className} "${(el.textContent || el.getAttribute('aria-label')) ?? ''}"`);
    // WebKit marks an element as under the pointer, or pressed, a moment
    // after the event: read it once it is.
    const moved = (state: ':hover' | ':active') =>
      b.evaluate(async (el, state) => {
        for (let i = 0; i < 60 && !el.matches(state); i++) {
          await new Promise(requestAnimationFrame);
        }
        return getComputedStyle(el).translate;
      }, state);
    const box = await b.boundingBox();
    if (!box) {
      throw new Error(`no box: ${name}`);
    }
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const hover = await moved(':hover');
    await page.mouse.down();
    const press = await moved(':active');
    await page.mouse.up();
    if (await b.evaluate((el) => getComputedStyle(el).outlineStyle !== 'none')) {
      faults.push(`${name}: a ring after a click`);
    }
    await page.mouse.move(0, 0);
    // The keyboard was used last, so the focus shows.
    await page.keyboard.press('Shift');
    const rest = await b.evaluate((el: HTMLButtonElement) => {
      el.disabled = true;
      const off = getComputedStyle(el);
      const disabled = `${off.filter} ${off.opacity} ${off.cursor}`;
      el.disabled = false;
      // The click may have left the focus here, as in WebKit on Linux;
      // focus() then does nothing, and no ring shows (19.321).
      el.blur();
      el.focus({ focusVisible: true } as FocusOptions);
      const on = getComputedStyle(el);
      const focus = `${on.outlineStyle} ${on.outlineWidth} ${on.outlineColor}`;
      // The ring lies inside every parent that clips what leaves it.
      const out = parseFloat(on.outlineOffset) + parseFloat(on.outlineWidth);
      const r = el.getBoundingClientRect();
      let cut = '';
      for (let p: Element | null = el; p && getComputedStyle(p).position !== 'fixed'; ) {
        p = p.parentElement;
        const s = p && getComputedStyle(p);
        if (!p || !s || (s.overflowX === 'visible' && s.overflowY === 'visible')) {
          continue;
        }
        const c = p.getBoundingClientRect();
        if (r.left - out < c.left - 1 || r.right + out > c.right + 1 || r.top - out < c.top - 1 || r.bottom + out > c.bottom + 1) {
          cut = p.className || p.tagName;
        }
      }
      el.blur();
      return { disabled, focus, cut };
    });
    if (rest.cut) {
      faults.push(`${name}: its ring is cut off by ${rest.cut}`);
    }
    looks.set(name, { hover, press, disabled: rest.disabled, focus: rest.focus });
  }
  await page.evaluate(() => {
    delete document.documentElement.dataset.still;
    document.querySelectorAll<HTMLElement>('[data-probe]').forEach((b) => {
      delete b.dataset.probe;
    });
  });
  return { looks, faults };
}

test('every button moves, dims and shows the focus as those of the menu (37.30)', async ({ browser }) => {
  const menu = await browser.newPage();
  await menu.goto('/?fake&nosplash&anim=off');
  await expect(menu.getByRole('button', { name: tr('menu.settings') })).toBeVisible();
  await still(menu);
  const first = await looksOf(menu);
  const want = [...first.looks.values()][0];
  if (!want) {
    throw new Error('no button in the menu');
  }
  // Up under the pointer, down when pressed, a gold ring.
  expect(parseFloat(want.hover.split(' ')[1] ?? '')).toBeLessThan(0);
  expect(parseFloat(want.press.split(' ')[1] ?? '')).toBeGreaterThan(0);
  expect(want.focus).toBe('solid 3px rgb(247, 222, 143)');
  const check = (name: string, { looks, faults }: Awaited<ReturnType<typeof looksOf>>) => {
    expect.soft(looks.size, `${name}: buttons`).toBeGreaterThan(0);
    expect.soft(faults, name).toEqual([]);
    for (const [button, look] of looks) {
      // A card rises higher; a speed is a part of one slip and stays in
      // line (its class is empty, its words are "2×"). The rest is the same.
      const speed = /^ "[\d.]+×"$/.test(button);
      const own = button.startsWith('card-button') ? { hover: look.hover } : speed ? { hover: '0px', press: '0px' } : {};
      expect.soft(look, `${name}: ${button}`).toEqual({ ...want, ...own });
    }
  };
  check('main menu', first);
  await menu.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(menu.getByRole('heading', { name: tr('settings.title') })).toBeVisible();
  check('settings', await looksOf(menu));
  await menu.keyboard.press('Escape');
  await menu.getByRole('button', { name: tr('menu.records'), exact: true }).click();
  await expect(menu.getByRole('list', { name: tr('records.list_label') })).toBeVisible();
  check('records', await looksOf(menu));
  await menu.getByRole('button', { name: trRe('records.watch_label') }).first().click();
  await expect(menu.getByRole('region', { name: tr('replay.label') })).toBeVisible();
  check('replay', await looksOf(menu));
  await menu.close();

  const page = await host(browser, ['Bea', 'Bob']);
  await still(page);
  // The table: Pass, End turn, both turn icons, Give ¢, the menu, history.
  await live(page, 'give');
  const table = await looksOf(page);
  check('table', table);
  for (const part of ['stack-pass', 'end-turn', 'turn-action', 'give-cents', 'game-menu-button', 'history-toggle']) {
    expect([...table.looks.keys()].filter((b) => b.includes(part)), part).not.toEqual([]);
  }
  for (const w of windows) {
    await show(page, w);
    check(w.name, await looksOf(page));
  }
  // A roll of the player's own that waits for its throw.
  await live(page);
  await page.evaluate(() => {
    const s = window.fourSouls.atTable();
    const game = structuredClone(s.game);
    const you = s.lobby.table.you;
    game.view.waiting = { kind: 6, player: you, text: { key: 'ask.throw' } };
    game.allowed = [{ player: you, kind: 9 }];
    window.fourSouls.store.setState({ game });
  });
  await expect(page.locator('.throw-button')).toBeVisible();
  check('throw', await looksOf(page, '.throw'));
});

// Pressed at each part of a line of words, the button stays down: the
// words under the pointer move with it, and WebKit then lets go (19.322).
// A wide system font (scale.spec.ts), as on Linux: there it showed.
test('a button of several parts stays down wherever it is pressed (19.322)', async ({ browser }) => {
  const page = await host(browser, ['Bea', 'Bob']);
  await still(page);
  await page.addStyleTag({ content: ':root { --font-ui: Verdana, "DejaVu Sans"; }' });
  await page.evaluate(() => {
    document.documentElement.dataset.still = '';
  });
  const dialog = windows.find((w) => w.name === 'ability dialog');
  if (!dialog) {
    throw new Error('no ability dialog');
  }
  await show(page, dialog);
  const line = page.locator('.ability-line').nth(1);
  const box = await line.boundingBox();
  if (!box) {
    throw new Error('no box');
  }
  const up: number[] = [];
  const points = 30;
  for (let i = 1; i < points; i++) {
    await page.mouse.move(0, 0);
    await page.mouse.move(box.x + (box.width * i) / points, box.y + box.height / 2);
    await expect.poll(() => line.evaluate((el) => getComputedStyle(el).translate)).toBe('0px -2px');
    await page.mouse.down();
    // Six frames: the browser finds what is under the pointer again.
    const pressed = await line.evaluate(async (el) => {
      for (let f = 0; f < 6; f++) {
        await new Promise(requestAnimationFrame);
      }
      return getComputedStyle(el).translate;
    });
    await page.mouse.up();
    if (pressed !== '0px 2px') {
      up.push(i);
    }
  }
  expect(up).toEqual([]);
});

test('a button that is off looks the same at once: Pass, End turn, Give ¢ and the turn icons (37.30)', async ({ browser }) => {
  const page = await host(browser, ['Bix', 'Boz']);
  await live(page, 'give');
  // As the game turns them off: an answer is on its way.
  const off = (sel: string) => page.locator(sel).evaluate((el) => `${String((el as HTMLButtonElement).disabled)} ${getComputedStyle(el).filter} ${getComputedStyle(el).opacity}`);
  await page.evaluate(() => {
    window.fourSouls.store.setState({ sent: window.fourSouls.inGame().game.step });
  });
  const want = 'true grayscale(0.8) brightness(0.75) 0.6';
  for (const sel of ['.stack-pass', '.end-turn', '.give-cents', '[data-tour="buy"]', '[data-tour="attack"]']) {
    await expect.poll(() => off(sel), sel).toBe(want);
  }
});

test('the focus ring shows on every table mat (37.30)', async ({ browser }) => {
  const page = await host(browser, ['Bud', 'Bly']);
  await live(page, 'give');
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
  await page.keyboard.press('Shift');
  for (const mat of ['basement', 'cathedral', 'halloween', 'christmas']) {
    await page.evaluate((mat) => {
      const s = window.fourSouls.store.getState();
      window.fourSouls.store.setState({ settings: { ...s.settings, mat } });
    }, mat);
    await expect(page.locator(`.mat-${mat}`).first()).toBeVisible();
    for (const sel of ['.stack-pass', '.end-turn', '.give-cents', '[data-tour="attack"]', '.game-menu-button', '.history-toggle']) {
      const b = page.locator(sel);
      await b.evaluate((el) => {
        (el as HTMLElement).focus({ focusVisible: true } as FocusOptions);
      });
      const box = await b.boundingBox();
      if (!box) {
        throw new Error(`no box: ${sel}`);
      }
      const png = await page.screenshot({ clip: { x: Math.floor(box.x) - 10, y: Math.floor(box.y) - 10, width: Math.ceil(box.width) + 20, height: Math.ceil(box.height) + 20 } });
      // From the middle of each side outward: gold, with ink next to it.
      const seen = await page.evaluate(async (data) => {
        const img = new Image();
        img.src = data;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g?.drawImage(img, 0, 0);
        const at = (x: number, y: number) => [...(g?.getImageData(Math.round(x), Math.round(y), 1, 1).data ?? [])].slice(0, 3);
        const gold = (p: number[]) => [247, 222, 143].every((v, i) => Math.abs(v - (p[i] ?? 0)) < 30);
        const dark = (p: number[]) => p.every((v) => v < 90);
        const [w, h] = [img.width, img.height];
        const lines = [
          Array.from({ length: 13 }, (_, i) => at(w / 2, 12 - i)),
          Array.from({ length: 13 }, (_, i) => at(w / 2, h - 13 + i)),
          Array.from({ length: 13 }, (_, i) => at(12 - i, h / 2)),
          Array.from({ length: 13 }, (_, i) => at(w - 13 + i, h / 2)),
        ];
        return lines.map((l) => l.some((p, i) => i > 0 && gold(p) && l.slice(Math.max(0, i - 3), i).some(dark)));
      }, `data:image/png;base64,${png.toString('base64')}`);
      expect.soft(seen, `${sel} on ${mat}`).toEqual([true, true, true, true]);
    }
  }
});
