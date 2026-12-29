// Windows and keys (37.4, FR-18, FR-21, FR-22, FR-25, FR-53): an open
// window owns the keyboard. Which windows block the table:
// "Windows and the keyboard" in docs/wiki/Layers.md. The hotkeys are F-15's.
import { expect, test } from './fixtures';
import { tr } from './locale';
import { play } from './menu';
import { shot } from './shot';
import { drawn, endTurnButton, endTurnQuestion, Intent } from './turn';
import { fast } from './server';
import { acts, bone, host, inside, live, named, openMenu, show, windows } from './windowCases';


test('no table hotkey works under an open window (FR-18)', async ({ browser }) => {
  const page = await host(browser, ['Kaa', 'Kbb']);

  // With no window, each key acts (F-15); End turn asks first (V-46).
  await live(page);
  for (const key of [' ', 'a', 'b', 'e']) {
    await page.keyboard.press(key);
  }
  expect(await acts(page)).toEqual([Intent.pass, Intent.attack, Intent.purchase]);
  await expect(endTurnQuestion(page)).toBeVisible();

  for (const c of windows) {
    await test.step(c.name, async () => {
      const dialog = await show(page, c);
      await shot(page, `window-${c.name.replaceAll(' ', '-')}`);
      for (const at of ['as it opens', 'with the focus lost']) {
        for (const key of [' ', 'a', 'b', 'e']) {
          await page.keyboard.press(key);
        }
        expect.soft(await acts(page), `${c.name}, ${at}: sent`).toEqual([]);
        await expect.soft(endTurnQuestion(page), `${c.name}, ${at}: End turn asks`).toHaveCount(0);
        await expect.soft(dialog, `${c.name}, ${at}: still open`).toBeVisible();
        await page.evaluate(() => {
          (document.activeElement as HTMLElement | null)?.blur();
        });
      }
    });
  }
});

test('a window takes the focus, keeps Tab inside, and says it is modal (FR-21, FR-53)', async ({ browser }) => {
  const page = await host(browser, ['Kcc', 'Kdd']);
  for (const c of windows) {
    await test.step(c.name, async () => {
      const dialog = await show(page, c);
      expect.soft(await inside(dialog), `${c.name}: focus as it opens`).toBe(true);
      if (c.name !== 'action menu') {
        await expect.soft(dialog, c.name).toHaveAttribute('aria-modal', 'true');
      }
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let i = 0; i < 12; i++) {
          await page.keyboard.press(key);
          if (!(await inside(dialog))) {
            expect.soft(`${key} ${String(i + 1)}`, `${c.name}: the focus left`).toBe('');
            break;
          }
        }
      }
      // Tab reaches a button, in WebKit too.
      expect.soft(await page.evaluate(() => document.activeElement?.matches('button, input, select')), `${c.name}: Tab finds a control`).toBe(true);
    });
  }
});

test('the focus goes back where it was when a window closes (FR-53)', async ({ browser }) => {
  const page = await host(browser, ['Kee', 'Kff']);
  await live(page, 'give');
  const give = page.getByRole('button', { name: tr('give.button') });
  await give.focus();
  await page.keyboard.press('Enter');
  await expect(named('give.title')(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(give).toBeFocused();

  const menu = page.getByRole('button', { name: tr('game_menu.button') });
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(named('game_menu.label')(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
});

test('Esc belongs to the top window only, wherever the focus is', async ({ browser }) => {
  const page = await host(browser, ['Kgg', 'Khh']);
  await live(page, 'menu');
  await bone(page);
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await page.evaluate(() => {
    window.fourSouls.store.setState({ notice: { kind: 'game_gone' } });
  });
  const notice = page.getByRole('dialog');
  await expect(notice).toBeVisible();
  await notice.getByRole('heading').click();
  await page.keyboard.press('Escape');
  await expect(notice).toHaveCount(0);
  await drawn(page);
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  expect(await acts(page)).toEqual([]);

  // Esc stays the app in the close question, over the game menu.
  await openMenu(page);
  await page.evaluate(() => {
    window.fourSouls.store.getState().askClose();
  });
  await expect(named('app.close_ask.title')(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(named('app.close_ask.title')(page)).toHaveCount(0);
  await drawn(page);
  await expect(named('game_menu.label')(page)).toBeVisible();
});

test('Esc on a menu screen under a notice closes the notice, not the screen', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const heading = page.getByRole('heading', { name: tr('settings.title') });
  await expect(heading).toBeVisible();
  await page.evaluate(() => {
    window.fourSouls.store.setState({ notice: { kind: 'game_gone' } });
  });
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await drawn(page);
  await expect(heading).toBeVisible();
});

test('the End turn question answers E and Esc after a click on its text (FR-22)', async ({ browser }) => {
  const page = await host(browser, ['Kii', 'Kjj']);
  await live(page);
  const question = endTurnQuestion(page);
  await endTurnButton(page).click();
  await shot(page, 'window-end-turn-question');
  await question.getByRole('heading').click();
  for (const key of [' ', 'a', 'b']) {
    await page.keyboard.press(key);
  }
  expect(await acts(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await endTurnButton(page).click();
  await question.getByRole('heading').click();
  // E confirms (V-46).
  await page.keyboard.press('e');
  await expect(question).toHaveCount(0);
  expect(await acts(page)).toEqual([Intent.endTurn]);
});

test('"View board" and the rollback vote leave the table its keys', async ({ browser }) => {
  const page = await host(browser, ['Kkk', 'Kll']);
  // F-20: behind "View board" the table answers as before.
  for (const change of ['choice', 'mode'] as const) {
    await live(page, change);
    await page.getByRole('button', { name: tr('choice.view_board') }).click();
    await expect(page.getByRole('group', { name: tr('choice.viewing') })).toBeVisible();
    await page.keyboard.press('a');
    expect(await acts(page), change).toEqual([Intent.attack]);
  }
  // A vote holds the game (ADR 020, item 5.8), so nothing is sent; but
  // it takes no focus, and Esc still puts a held hand card back.
  await live(page, 'vote');
  const vote = named('rollback.label')(page);
  await expect(vote).toBeVisible();
  await shot(page, 'window-rollback-vote');
  expect(await inside(vote)).toBe(false);
  await expect(vote).not.toHaveAttribute('aria-modal', 'true');
  for (const key of [' ', 'a', 'b', 'e']) {
    await page.keyboard.press(key);
  }
  expect(await acts(page)).toEqual([]);
});

test('Enter presses Next in the tutorial, also in a text step after an action (FR-25)', async ({ browser }) => {
  const page = await host(browser, ['Kmm', 'Knn']);
  await live(page);
  await page.evaluate(() => {
    const { store } = window.fourSouls;
    store.getState().startGuide([
      { id: 'one', text: () => 'one', target: 'coins' },
      { id: 'wait', text: () => 'wait', target: 'coins', hold: true, done: () => (window as unknown as { ready?: boolean }).ready === true },
      { id: 'two', text: () => 'two', target: 'coins' },
      { id: 'act', text: () => 'act', target: 'end-turn', keys: ['e'], done: () => false },
      { id: 'end', text: () => 'end' },
    ]);
  });
  const at = (id: string) => expect(page.locator('.tutorial')).toHaveAttribute('data-step', id);
  await at('one');
  await page.keyboard.press('Enter');
  await at('wait');
  // A hold step's Next is off until the app is done.
  await page.keyboard.press('Enter');
  await at('wait');
  await page.evaluate(() => {
    (window as unknown as { ready?: boolean }).ready = true;
    window.fourSouls.store.getState().guideCheck();
  });
  await expect(page.getByRole('button', { name: tr('tutorial.next') })).toBeEnabled();
  await page.keyboard.press('Enter');
  await at('two');
  await page.keyboard.press('Enter');
  await at('act');
  // An action step has no Next.
  await page.keyboard.press('Enter');
  await at('act');
  // The question it opens owns the keys; E and Enter there are its own.
  await page.keyboard.press('e');
  await expect(endTurnQuestion(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(endTurnQuestion(page)).toHaveCount(0);
  await at('act');
  expect(await acts(page)).toEqual([]);
});

test('the first step of the real tutorial moves on by Enter (FR-25)', async ({ page }) => {
  await page.goto(fast());
  await play(page);
  await page.getByRole('button', { name: tr('menu.learn'), exact: true }).click();
  await page.getByRole('button', { name: tr('learn.start_label', { name: tr('learn.controls') }) }).click();
  await expect(page.locator('.tutorial')).toHaveAttribute('data-step', 'welcome');
  await page.keyboard.press('Enter');
  await expect(page.locator('.tutorial')).not.toHaveAttribute('data-step', 'welcome');
});
