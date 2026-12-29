import type { Locator, Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { locale } from './locale';

const root = join(import.meta.dirname, '..', '..');
// Another language's shots go into a folder of their own (16.2).
const outDir = join(root, '.cache', 'screenshots', ...(locale === 'en' ? [] : [locale]));

// shot saves the page as screen-<name>.png when SCREENSHOTS is set.
// wait lets a motion reach the moment the picture shows, in ms; without
// SCREENSHOTS nobody waits for a picture (FR-97).
export async function shot(page: Page, name: string, wait = 0): Promise<void> {
  if (process.env.SCREENSHOTS) {
    if (wait > 0) {
      await page.waitForTimeout(wait);
    }
    await page.screenshot({ path: join(outDir, `screen-${name}.png`) });
  }
}

// shotWhen is shot of something that ends by itself, once l is there; the
// picture alone waits for it, so the test reads it from a record (40.6).
// Not until it is visible: a note or a drawn card has no box of its own.
export async function shotWhen(l: Locator, name: string, wait = 0): Promise<void> {
  if (process.env.SCREENSHOTS) {
    await l.first().waitFor({ state: 'attached' });
    await shot(l.page(), name, wait);
  }
}

// shotOf saves one element as screen-<name>.png when SCREENSHOTS is set.
export async function shotOf(l: Locator, name: string): Promise<void> {
  if (process.env.SCREENSHOTS) {
    await l.screenshot({ path: join(outDir, `screen-${name}.png`) });
  }
}

// realAssets serves cards, backs, mats, dice, fonts and sounds from the
// private images submodule when SCREENSHOTS is set and the submodule is
// there, so screenshots show the real images. Tests never depend on it.
// A missing file falls back to the test's own route, if any (19.82).
// TEXT_CARDS=1 leaves them out: every card shows its text, in the
// screenshots' language, as in a public clone (29.10).
export async function realAssets(page: Page): Promise<void> {
  const dir = join(root, 'pkg', 'card_db', 'images');
  if (!process.env.SCREENSHOTS || process.env.TEXT_CARDS || !existsSync(dir)) {
    return;
  }
  await page.route(/\/cardimg\/.+\.(webp|ttf|mp3)$/, async (route) => {
    const name = normalize(new URL(route.request().url()).pathname.replace(/^\/cardimg\//, ''));
    const file = join(dir, name);
    const inside = !name.startsWith('..') && existsSync(file);
    const types: Record<string, string> = { '.ttf': 'font/ttf', '.mp3': 'audio/mpeg' };
    const contentType = types[extname(name)] ?? 'image/webp';
    await (inside ? route.fulfill({ path: file, contentType }) : route.fallback());
  });
}
