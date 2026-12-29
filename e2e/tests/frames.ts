import type { Page } from '@playwright/test';

// frameEvery gives the page made-up frame times, ms apart, whatever the
// machine manages: requestAnimationFrame still runs once a real frame.
// The time so far is in window.frameTime.
export async function frameEvery(page: Page, ms: number): Promise<void> {
  await page.addInitScript((ms) => {
    const w = window as unknown as { frameTime: number };
    w.frameTime = 0;
    let real = -1;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (done) =>
      raf((now) => {
        // Every call of one real frame gets the same time.
        if (now !== real) {
          real = now;
          w.frameTime += ms;
        }
        done(w.frameTime);
      });
  }, ms);
}
