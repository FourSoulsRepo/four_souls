import { describe, expect, it, vi } from 'vitest';
import type { CardInfo } from '../src/cards';
import { hasImages, thumbnailURL } from './images';

const card = (image: string): CardInfo => ({ ref: 'x', set: 'b2', type: '', kind: '', name: 'X', effects: [], footnotes: [], stats: [], rewards: [], image });

describe('thumbnailURL', () => {
  it('makes one object URL per path and reuses it', () => {
    const image = vi.fn((path: string) => (path === 'b2/a_penny.webp' ? new Uint8Array([1, 2, 3]) : null));
    const first = thumbnailURL({ image }, 'b2/a_penny.webp');
    expect(first).toMatch(/^blob:/);
    expect(thumbnailURL({ image }, 'b2/a_penny.webp')).toBe(first);
    expect(image).toHaveBeenCalledTimes(1);
  });

  it('is null for a missing thumbnail, asked once', () => {
    const image = vi.fn(() => null);
    expect(thumbnailURL({ image }, 'b2/nope.webp')).toBeNull();
    expect(thumbnailURL({ image }, 'b2/nope.webp')).toBeNull();
    expect(image).toHaveBeenCalledTimes(1);
  });

  it('never asks for a card without an image', () => {
    const image = vi.fn(() => null);
    expect(thumbnailURL({ image }, '')).toBeNull();
    expect(image).not.toHaveBeenCalled();
  });
});

describe('hasImages', () => {
  it('is true when any card has an image path', () => {
    expect(hasImages([card(''), card('b2/a_penny.webp')])).toBe(true);
    expect(hasImages([card(''), card('')])).toBe(false);
  });
});
