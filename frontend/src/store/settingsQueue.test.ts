import { describe, expect, it } from 'vitest';
import type { Settings } from '../bridge';
import { noHostSetup } from '../hostSetup';
import { createSettingsQueue } from './settingsQueue';

const start: Settings = { nickname: 'Ann', recent: [], animation: 'normal', fullscreen: false, mat: '', dice: 'tear', no_end_turn_ask: false, rejoin: { address: '', token: '', game: '', via: '' }, host: noHostSetup, lan_address: '', language: '', volume: 100, scale: 100, tutorial_offered: false };

// disk is a slow settings file: a save waits until the test ends it.
function disk() {
  let stored = start;
  const waiting: { settings: Settings; end: (error?: Error) => void }[] = [];
  const patch = createSettingsQueue(
    () => stored,
    (settings) =>
      new Promise((resolve, reject) => {
        waiting.push({
          settings,
          end: (error) => {
            if (error) {
              reject(error);
            } else {
              stored = settings;
              resolve();
            }
          },
        });
      }),
  );
  // next is the save on its way; there must be exactly one.
  const next = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(waiting).toHaveLength(1);
    const save = waiting.shift();
    if (!save) {
      throw new Error('no save');
    }
    return save;
  };
  return { patch, next, waiting, stored: () => stored };
}

describe('the settings queue (FR-13)', () => {
  it('two overlapping saves keep both changes, one save at a time', async () => {
    const d = disk();
    const first = d.patch({ volume: 40 });
    const second = d.patch({ scale: 120 });
    (await d.next()).end();
    (await d.next()).end();
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(d.stored()).toEqual({ ...start, volume: 40, scale: 120 });
  });

  it('a function sees the newest settings when its turn comes', async () => {
    const d = disk();
    void d.patch({ volume: 40 });
    const second = d.patch((s) => ({ volume: s.volume + 5 }));
    (await d.next()).end();
    (await d.next()).end();
    await second;
    expect(d.stored().volume).toBe(45);
  });

  it('null saves nothing', async () => {
    const d = disk();
    expect(await d.patch(() => null)).toBe(false);
    expect(d.waiting).toHaveLength(0);
  });

  it('a failed save is its own: the next one goes on without its change', async () => {
    const d = disk();
    const first = d.patch({ nickname: 'x'.repeat(30) });
    const failed = expect(first).rejects.toThrow('too long');
    const second = d.patch({ volume: 40 });
    (await d.next()).end(new Error('too long'));
    (await d.next()).end();
    await failed;
    expect(await second).toBe(true);
    expect(d.stored()).toEqual({ ...start, volume: 40 });
  });
});
