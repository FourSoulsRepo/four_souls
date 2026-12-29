// Where an element is on screen, for tests that move the mouse to it.
import type { Locator } from '@playwright/test';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function box(l: Locator): Promise<Box> {
  const b = await l.boundingBox();
  if (!b) {
    throw new Error(`no box: ${l.toString()}`);
  }
  return b;
}

export async function middle(l: Locator): Promise<{ x: number; y: number }> {
  const b = await box(l);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
