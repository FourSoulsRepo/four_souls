// Reconnecting that cannot simply work (step 37.2): the seat was voted
// out, or the player leaves during a stuck attempt.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { tr } from './locale';
import { appURL } from './server';
import { shot } from './shot';

const fast = () => `${appURL()}&anim=off`;

interface Wire {
  fourSouls: { drop: () => void };
  // held: new sockets reach nobody; opened counts the others.
  held: boolean;
  opened: number;
}

// holdSockets makes every new socket hang while wire.held is set, as
// with a host that never answers, and counts the ones that go through.
async function holdSockets(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as Wire;
    w.held = false;
    w.opened = 0;
    const Real = WebSocket;
    class Held extends EventTarget {
      readonly OPEN = 1;
      readyState = 0;
      close() {
        this.readyState = 3;
      }
    }
    window.WebSocket = new Proxy(Real, {
      construct(target, args: [string]) {
        if (w.held) {
          return new Held();
        }
        w.opened++;
        return new target(...args);
      },
    });
  });
}

const hold = (page: Page, held: boolean) =>
  page.evaluate((on) => {
    (window as unknown as Wire).held = on;
  }, held);
const opened = (page: Page) => page.evaluate(() => (window as unknown as Wire).opened);
const drop = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as Wire).fourSouls.drop();
  });

test('a player voted out while away sees why, then the game list (FR-01)', async ({ browser }) => {
  const [amy, ben] = await startGame(browser, ['Amy', 'Ben'], { url: fast() });
  if (!amy || !ben) {
    throw new Error('no pages');
  }
  await holdSockets(ben);
  await hold(ben, true);
  await drop(ben);
  const paused = amy.getByRole('dialog', { name: tr('pause.label') });
  await expect(paused).toBeVisible();
  // A kick vote opens 2 s after the drop on this server (GR-11).
  await expect(async () => {
    await paused.getByRole('button', { name: tr('pause.kick') }).click();
    await expect(paused).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });

  await hold(ben, false);
  const notice = ben.getByRole('dialog', { name: tr('notice.kicked.title') });
  // The hanging attempt ends after 5 s, then the next one asks.
  await expect(notice).toContainText(tr('notice.kicked.text'), { timeout: 20_000 });
  await expect(ben.getByRole('heading', { name: tr('lobby.games.title'), exact: true })).toBeVisible();
  await shot(ben, 'notice-kicked');
  await notice.getByRole('button', { name: tr('notice.ok') }).click();
  await expect(notice).toHaveCount(0);
  // One connection that is refused, one for the game list; it was 539
  // in 12 s. The wait shows that no more follow.
  await ben.waitForTimeout(3000);
  expect(await opened(ben)).toBe(2);
});

test('leaving during a stuck reconnect: a drop in the next game reconnects (FR-02)', async ({ browser }) => {
  const [, dee] = await startGame(browser, ['Cal', 'Dee'], { url: fast() });
  if (!dee) {
    throw new Error('no pages');
  }
  await dee.evaluate(() => {
    (window as unknown as { fourSouls: { lostDialogAfter: (ms: number) => void } }).fourSouls.lostDialogAfter(300);
  });
  await holdSockets(dee);
  await hold(dee, true);
  await drop(dee);
  await dee.getByRole('dialog', { name: tr('lost.title') }).getByRole('button', { name: tr('lost.leave') }).click();
  await expect(dee.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
  await hold(dee, false);

  // The same page, without a restart, plays a tutorial game next.
  await dee.getByRole('button', { name: tr('menu.learn'), exact: true }).click();
  await dee.getByRole('button', { name: tr('learn.start') }).first().click();
  await expect(dee.locator('.player-bottom')).toBeVisible();
  const before = await opened(dee);
  await drop(dee);
  await expect.poll(() => opened(dee)).toBe(before + 1);
  await expect(dee.getByRole('status', { name: tr('lost.reconnecting_label') })).toHaveCount(0);
  await expect(dee.getByRole('dialog', { name: tr('lost.title') })).toHaveCount(0);
  await expect(dee.locator('.player-bottom')).toBeVisible();
});
