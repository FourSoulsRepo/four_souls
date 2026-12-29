// Sounds in a real browser (37.20): each file is read once and then
// plays from memory (FR-33), and a long game's thousands of sounds never
// run out of what browsers cap per page (19.135): once media players,
// now none is used.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { tr } from './locale';

// wav is a silent WAV file: 8 kHz, 16 bit, mono.
function wav(seconds: number): Buffer {
  const samples = 8000 * seconds;
  const b = Buffer.alloc(44 + samples * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + samples * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples * 2, 40);
  return b;
}

const kinds = 20;

// open loads twenty sounds of that many seconds. It gives the files
// asked for so far, and the page's console errors about sound.
async function open(page: Page, seconds: number): Promise<{ asked: string[]; errors: string[] }> {
  const asked: string[] = [];
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && /audio|media|sound/i.test(m.text())) {
      errors.push(m.text());
    }
  });
  await page.route(/\/test-sounds\/.+\.wav$/, (route) => {
    asked.push(new URL(route.request().url()).pathname);
    return route.fulfill({ body: wav(seconds), contentType: 'audio/wav' });
  });
  await page.goto('/?fake&nosplash');
  await page.waitForFunction(() => 'fourSouls' in window);
  // The app's own list, whose files are not here, comes first.
  await page.waitForFunction(() => window.fourSouls.store.getState().cards.size > 0);
  await page.evaluate((kinds) => {
    const names = Array.from({ length: kinds }, (_, i) => `s${String(i)}`);
    const { sounds } = window.fourSouls;
    sounds.load(Object.fromEntries(names.map((n) => [n, [`/test-sounds/${n}.wav`]])) as unknown as Parameters<typeof sounds.load>[0]);
  }, kinds);
  // The player's first click lets the page make sound.
  await page.getByRole('button', { name: tr('menu.play'), exact: true }).click();
  return { asked, errors };
}

// playAll plays every sound once in each round, and gives the most that
// played at once. A sound starts again only after 80 ms (20.14), so a
// round waits a little longer than that.
function playAll(page: Page, rounds: number): Promise<number> {
  return page.evaluate(
    async ({ kinds, rounds }) => {
      const { sounds } = window.fourSouls;
      let most = 0;
      for (let round = 0; round < rounds; round++) {
        for (let i = 0; i < kinds; i++) {
          sounds.play(`s${String(i)}` as Parameters<typeof sounds.play>[0]);
        }
        await new Promise((r) => setTimeout(r, 90));
        most = Math.max(most, sounds.live());
      }
      return most;
    },
    { kinds, rounds },
  );
}

test('1200 plays read each file once and keep at most 16 sounds', async ({ page }) => {
  // Six seconds each: none ends before the last has started.
  const { asked, errors } = await open(page, 6);
  expect(await playAll(page, 60)).toBe(16);
  expect(asked.length).toBe(kinds);
  expect(new Set(asked).size).toBe(kinds);
  expect(errors).toEqual([]);
});

test('a sound that is over is let go', async ({ page }) => {
  await open(page, 1);
  expect(await playAll(page, 10)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => window.fourSouls.sounds.live())).toBe(0);
});
