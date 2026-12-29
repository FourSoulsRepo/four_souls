// Card thumbnails from the engine (ADR 038, 26.3). A build with images
// gives each card that has one an image path, e.g. "b2/a_penny.webp";
// fourSouls.image(path) answers its WebP bytes. The page makes one
// object URL per path, on first use, and keeps it for the page's life.
import type { CardInfo } from '../src/cards';
import type { Engine } from './engine';

const urls = new Map<string, string | null>();

// thumbnailURL is the object URL of a card's thumbnail, or null when the
// build has no images or the card has none.
export function thumbnailURL(engine: Pick<Engine, 'image'>, path: string): string | null {
  if (path === '') {
    return null;
  }
  let url = urls.get(path);
  if (url === undefined) {
    const bytes = engine.image(path);
    url = bytes ? URL.createObjectURL(new Blob([bytes], { type: 'image/webp' })) : null;
    urls.set(path, url);
  }
  return url;
}

// hasImages says whether the build has card thumbnails.
export function hasImages(cards: readonly CardInfo[]): boolean {
  return cards.some((c) => c.image !== '');
}
