// Settings saves, one at a time (FR-13). A save writes the whole
// settings object, so each change is merged into the newest settings
// when its turn comes: two saves on their way keep both changes. Pure.
import type { Settings } from '../bridge';

// SettingsChange is the fields to change, or a function that gives them
// from the newest settings; null: nothing to save.
export type SettingsChange = Partial<Settings> | ((now: Settings) => Partial<Settings> | null);

// createSettingsQueue makes the queue: now reads the newest settings,
// save stores the merged ones and makes them the newest. The queue tells
// whether it saved; a failed save rejects for its caller only.
export function createSettingsQueue(now: () => Settings, save: (s: Settings) => Promise<void>): (change: SettingsChange) => Promise<boolean> {
  let last: Promise<unknown> = Promise.resolve();
  return (change) => {
    const turn = last.then(async () => {
      const s = now();
      const patch = typeof change === 'function' ? change(s) : change;
      if (patch === null) {
        return false;
      }
      await save({ ...s, ...patch });
      return true;
    });
    last = turn.catch(() => undefined);
    return turn;
  };
}
