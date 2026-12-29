// The shared helpers tell the truth (40.4): each one is given a page
// with a fault, and has to see it.
import type { Page } from '@playwright/test';
import { feed, record, recordEach, recordEffects, recordEvents } from './feed';
import { expect, test } from './fixtures';
import { setSpeed, startGame } from './game';
import { fast } from './server';
import { act, activePage, click, enabled, Intent, otherPage, outlast, passButton, seen, sends, settle, untilIdle } from './turn';

// why is the message a helper fails with.
async function why(run: Promise<unknown>): Promise<string> {
  return run.then(
    () => 'it passed',
    (e: unknown) => String(e),
  );
}

// setBehind marks the page as behind the server, or not.
async function setBehind(page: Page, behind: boolean): Promise<void> {
  await page.evaluate((behind) => {
    window.fourSouls.store.setState({ behind });
  }, behind);
}

// endTurnOf sends End turn for the page's player, whoever's turn it is.
const endTurnOf = (page: Page) =>
  page.evaluate((kind) => {
    const s = window.fourSouls.atTable();
    s.act({ player: s.lobby.table.you, kind });
  }, Intent.endTurn);

test('act fails when the press sends nothing, or the server refuses; it presses once', async ({ browser }) => {
  const pages = await startGame(browser, ['Ann', 'Bo'], { url: fast() });
  const active = await activePage(pages, click);
  const other = otherPage(pages, active);
  let presses = 0;
  const press = (run: () => Promise<unknown>) => () => {
    presses++;
    return run();
  };
  expect(await why(act(active, press(() => active.mouse.click(1, 1))))).toMatch(/the press sent nothing: .*"step":/);
  expect(presses).toBe(1);
  // Only the active player may end the turn.
  expect(await why(act(other, press(() => endTurnOf(other))))).toContain('the server refused: ');
  expect(presses).toBe(2);
  // A press that is answered: the page shows a new step.
  const { step } = await seen(active);
  await act(active, press(() => endTurnOf(active)));
  expect((await seen(active)).step).toBeGreaterThan(step);
  expect(presses).toBe(3);
});

test('sends counts an intent the server refused', async ({ browser }) => {
  const pages = await startGame(browser, ['Cid', 'Dee'], { url: fast() });
  const other = otherPage(pages, await activePage(pages, click));
  expect(await sends(other, () => other.mouse.click(1, 1))).toEqual([]);
  const sent = await sends(other, async () => {
    await endTurnOf(other);
    await expect.poll(() => other.evaluate(() => window.fourSouls.store.getState().error)).not.toBe('');
  });
  expect(sent.map((i) => i.kind)).toEqual([Intent.endTurn]);
  // The store has forgotten it: a check of its sent would pass.
  expect(await other.evaluate(() => window.fourSouls.store.getState().sent)).toBeNull();
});

test('settle names the state of a stuck game, and presses nothing twice', async ({ browser }) => {
  const pages = await startGame(browser, ['Eli', 'Fay'], { url: fast() });
  const active = await activePage(pages, click);
  const never = () => false;
  // Nobody can move: the page waits for an update that never comes.
  await setBehind(active, true);
  expect(await why(settle(pages, click, never, 1000))).toMatch(/the game never settled: no page moved for 1 s: .*"step":\d+.*"behind":true/);
  await setBehind(active, false);
  // A Pass that does nothing is pressed once.
  await act(active, () => active.keyboard.press('b'));
  await expect(passButton(active)).toBeEnabled();
  let presses = 0;
  const dead = () => {
    presses++;
    return Promise.resolve();
  };
  expect(await why(settle(pages, dead, never))).toContain('sent nothing');
  expect(presses).toBe(1);
  // So is one whose intent the server refuses.
  const refused = async () => {
    presses++;
    await active.evaluate(() => {
      window.fourSouls.store.getState().act({ player: 0, kind: 99 });
    });
  };
  expect(await why(settle(pages, refused, never))).toContain('the server took no answer to step');
  expect(presses).toBe(2);
});

test('untilIdle and feed wait for a page that is behind, and for pages at different steps', async ({ browser }) => {
  const pages = await startGame(browser, ['Gil', 'Hal'], { url: fast() });
  const [gil, hal] = pages;
  if (!gil || !hal) {
    throw new Error('no pages');
  }
  await setBehind(hal, true);
  // The update waits until the page is at rest: the one on its way comes
  // first, so it does not replace the made-up one (19.279).
  const fed = feed(pages, (game, turn) => {
    game.view.turn.number = turn;
    return game.step;
  }, 7);
  expect(await why(untilIdle(pages, 500))).toContain('the pages never came to rest');
  expect((await Promise.all(pages.map(seen))).map((s) => s.turn)).toEqual([1, 1]);
  await hal.evaluate(() => {
    const { store, inGame } = window.fourSouls;
    const { game } = inGame();
    store.getState().receive({ type: 'update', data: { ...game, events: [] } });
  });
  const step = await fed;
  for (const page of pages) {
    await expect.poll(async () => (await seen(page)).step).toBe(step);
    expect((await seen(page)).turn).toBe(7);
  }
  // Two updates in one go, on one page: the pages are apart now.
  await feed(gil, (game, _, send) => {
    game.view.turn.number = 8;
    send();
    game.view.turn.number = 9;
    send();
  });
  await untilIdle([gil]);
  expect(await seen(gil)).toMatchObject({ step: step + 2, turn: 9 });
  expect(await why(untilIdle(pages, 500))).toContain('the pages never came to rest');
});

test('record keeps what was over before the test could look', async ({ browser }) => {
  const [page] = await startGame(browser, ['Ivo', 'Jo'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  const notes = await record(page, () => document.querySelector('#short')?.textContent ?? undefined);
  const turns = await record(page, (plus) => (window.fourSouls.store.getState().game?.view.turn.number ?? 0) + plus, 10);
  // Each note is there for one task: no look from outside finds it.
  await page.evaluate(async () => {
    for (const text of ['one', 'two', 'two']) {
      const el = document.createElement('p');
      el.id = 'short';
      el.textContent = text;
      document.body.append(el);
      await new Promise((r) => setTimeout(r, 0));
      el.remove();
      await new Promise((r) => setTimeout(r, 0));
    }
  });
  await expect(page.locator('#short')).toHaveCount(0);
  expect(await notes()).toEqual(['one', 'two', 'two']);
  await feed(page, (game) => {
    game.view.turn.number = 5;
  });
  await expect.poll(turns).toEqual([11, 15]);
});

test('recordEach keeps each element once, as it came, also two alike in a row', async ({ browser }) => {
  const [page] = await startGame(browser, ['Mia', 'Ned'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  const marks = await recordEach(page, '.short', (el, tag) => `${tag} ${el.textContent}`, 'saw');
  await page.evaluate(async () => {
    const task = () => new Promise((r) => setTimeout(r, 0));
    const add = (text: string, look = '') => {
      const el = document.createElement('p');
      el.className = 'short';
      el.textContent = text;
      el.style.cssText = look;
      document.body.append(el);
      return el;
    };
    // The second one replaces the first: the page is never without one.
    const one = add('hit');
    await task();
    one.replaceWith(add('hit'));
    await task();
    // Two at once; a change of one is no new one.
    add('left');
    add('right').dataset.n = '1';
    await task();
    // A hidden one counts once it shows; one with no size counts.
    const late = add('late', 'visibility: hidden');
    add('small', 'transform: scale(0)');
    await task();
    late.style.visibility = 'visible';
    await task();
    add('never', 'display: none');
    await task();
    for (const el of document.querySelectorAll('.short')) {
      el.remove();
    }
  });
  await expect(page.locator('.short')).toHaveCount(0);
  expect(await marks()).toEqual(['saw hit', 'saw hit', 'saw left', 'saw right', 'saw small', 'saw late']);
});

test('recordEffects keeps every effect played, in order, also one that plays twice', async ({ browser }) => {
  const [page] = await startGame(browser, ['Ola', 'Pia'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  await setSpeed(page, 'fast');
  const effects = await recordEffects(page);
  await feed(page, (game) => {
    const cent = { kind: 'gained_cents', player: 0, amount: 1 };
    game.events = [cent, cent, { kind: 'lost_cents', player: 1, amount: 2 }];
  });
  await untilIdle([page]);
  expect((await effects()).map((e) => e.kind === 'popup' && e.text)).toEqual(['+1¢', '+1¢', '−2¢']);
});

test('recordEvents keeps the events of each update, also of two at once', async ({ browser }) => {
  const [page] = await startGame(browser, ['Kia', 'Lee'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  const events = await recordEvents(page);
  await feed(page, (game, _, send) => {
    game.events = [{ kind: 'gained_cents', player: 0, amount: 1 }];
    send();
    game.events = [{ kind: 'gained_cents', player: 1, amount: 2 }];
    send();
  });
  await untilIdle([page]);
  expect((await events()).map((e) => e.amount)).toEqual([1, 2]);
});

test('outlast ends after a shorter timer of the page, however late that one is', async ({ page }) => {
  await page.setContent('<p>waits</p>');
  await page.evaluate(() => {
    // The page stops, then sets its timer: that one is late.
    setTimeout(() => {
      const end = performance.now() + 700;
      while (performance.now() < end) {
        // busy
      }
      setTimeout(() => {
        document.body.textContent = 'done';
      }, 200);
    }, 0);
  });
  await outlast(page, 300);
  expect(await page.evaluate(() => document.body.textContent)).toBe('done');
});

test('enabled answers at once for a button that is gone', async ({ page }) => {
  await page.setContent('<button>on</button><button disabled>off</button><button aria-disabled="true">dim</button>');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  expect(await enabled(button('on'))).toBe(true);
  expect(await enabled(button('off'))).toBe(false);
  expect(await enabled(button('dim'))).toBe(false);
  expect(await enabled(button('gone'))).toBe(false);
});
