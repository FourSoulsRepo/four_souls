// What a page plays: its sounds, and the animations its scripts start.
// Each still runs.
import type { Page } from '@playwright/test';

interface Spied {
  played: string[];
  anims: { cls: string; ms: number; easing: string }[];
}

// listenSounds records the file of every sound played from now on (15.50).
export async function listenSounds(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as Spied;
    w.played = [];
    window.fourSouls.sounds.hear((url) => w.played.push(url));
  });
}

export function playedSounds(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as Spied).played);
}

// timesPlayed is how often the page played this sound.
export async function timesPlayed(page: Page, sound: string): Promise<number> {
  return (await playedSounds(page)).filter((p) => p === `/cardimg/assets/sounds/${sound}.mp3`).length;
}

// spy records the sounds, and every WAAPI animation started from now on.
export async function spy(page: Page): Promise<void> {
  await listenSounds(page);
  await page.evaluate(() => {
    const w = window as unknown as Spied;
    w.anims = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, keys: Keyframe[] | PropertyIndexedKeyframes | null, o?: number | KeyframeAnimationOptions) {
      const t = typeof o === 'number' ? { duration: o } : (o ?? {});
      w.anims.push({ cls: typeof this.className === 'string' ? this.className : '', ms: Number(t.duration ?? 0), easing: t.easing ?? '' });
      return animate.call(this, keys, o);
    };
  });
}

// anims are the animations started on elements whose class has cls, with
// their time in ms and their curve.
export function anims(page: Page, cls: string): Promise<{ ms: number; easing: string }[]> {
  return page.evaluate(
    (c) => (window as unknown as Spied).anims.filter((a) => a.cls.split(' ').includes(c)).map((a) => ({ ms: a.ms, easing: a.easing })),
    cls,
  );
}
