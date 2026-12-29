// One clock for a page's motion (40.7, ADR 056): the test says how much
// time passes, and timers, frames, Motion and Web Animations all move by
// just that, on any machine. Playwright's page clock drives the first
// two; ownTime drives the rest from its frames.
import type { Page } from '@playwright/test';
import { seen } from './turn';

// withClock is startGame's open for a page whose time a test takes over
// later. Motion keeps the requestAnimationFrame it finds as it loads, so
// the clock must be there before the app. Until ownTime it runs as usual.
export async function withClock(page: Page): Promise<void> {
  await page.clock.install();
}

// ownTime stops the page's time, for good. The table must be at rest: a
// motion under way is not taken over. Looping motions keep real time.
export async function ownTime(page: Page): Promise<void> {
  const now = await page.evaluate(() => {
    // The jump below is no lost connection.
    Object.assign(window.fourSouls.watchTimes, { action: Infinity, quiet: Infinity, jump: Infinity });
    return Date.now();
  });
  // A minute on, as the page's time goes on until it stops.
  await page.clock.pauseAt(now + 60_000);
  // On a frame, so every run has its frames at the same moments.
  await page.clock.runFor(await page.evaluate(() => 16 - (performance.now() % 16)));
  await page.evaluate(() => {
    const { motion } = window.fourSouls;
    motion.config.useManualTiming = true;
    motion.frame(performance.now());
    // since is when each animation that ends has started.
    const since = new Map<Animation, number>();
    const hold = (a: Animation) => {
      if (!since.has(a) && a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity) {
        a.pause();
        since.set(a, performance.now());
      }
    };
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
      const a = animate.apply(this, args);
      hold(a);
      return a;
    };
    // CSS starts its motions by itself, as the page changes.
    const css = () => {
      document.getAnimations().forEach(hold);
    };
    new MutationObserver(css).observe(document, { childList: true, subtree: true, attributes: true });
    const frame = () => {
      // First, so this runs before every other call of the next frame.
      requestAnimationFrame(frame);
      const now = performance.now();
      css();
      motion.frame(now);
      for (const [a, at] of since) {
        const end = Number(a.effect?.getComputedTiming().endTime);
        if (a.playState === 'idle') {
          since.delete(a);
        } else if (now - at < end) {
          a.currentTime = now - at;
        } else {
          // The browser tells of an end in a frame of its own, late: it
          // is told here, once.
          since.delete(a);
          const done = a.onfinish;
          a.onfinish = null;
          a.finish();
          done?.call(a, new AnimationPlaybackEvent('finish', { currentTime: end }));
        }
      }
    };
    requestAnimationFrame(frame);
  });
}

// pass lets ms go by, in frames of 16 ms.
export async function pass(page: Page, ms: number): Promise<void> {
  await page.clock.runFor(ms);
}

// playOut lets time go by until playback is at rest and its marks are
// gone. It fails after a minute of the page's time.
export async function playOut(page: Page): Promise<void> {
  for (let ms = 0; ms < 60_000; ms += 500) {
    const { playing } = await seen(page);
    if (playing === 0 && (await page.locator('.effects, .effects-trail > *').count()) === 0) {
      return;
    }
    await pass(page, 500);
  }
  throw new Error('playback never came to rest');
}
