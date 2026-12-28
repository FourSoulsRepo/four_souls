// Who gets a key (FR-99): the decisions of keys.ts as a table. The
// hotkeys are F-15's; the windows' rules are "Windows and the keyboard"
// in docs/wiki/Layers.md.
import { describe, expect, it } from 'vitest';
import { tableKey, windowKey, type Press } from './keys';
import type { Keys } from './modal';

const press = (key: string, more: Partial<Press> = {}): Press => ({ key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...more });

describe('tableKey', () => {
  const free = { gated: false, blocked: false, aside: false };
  it.each([
    ['the key', press('b'), free, 'run'],
    ['with Caps Lock or Shift', press('B'), free, 'run'],
    ['another key', press('a'), free, 'leave'],
    ['a repeat of a held key', press('b', { repeat: true }), free, 'hold'],
    ['Ctrl+B', press('b', { ctrlKey: true }), free, 'leave'],
    ['Cmd+B', press('b', { metaKey: true }), free, 'leave'],
    ['Alt+B', press('b', { altKey: true }), free, 'leave'],
    ['stopped by a tutorial step', press('b'), { ...free, gated: true }, 'leave'],
    ['under an open window', press('b'), { ...free, blocked: true }, 'leave'],
    ['a repeat under an open window', press('b', { repeat: true }), { ...free, blocked: true }, 'leave'],
    ['in a text field, a dialog or a menu', press('b'), { ...free, aside: true }, 'leave'],
  ] as const)('%s', (_, e, at, want) => {
    expect(tableKey(e, 'b', at)).toBe(want);
  });

  it('takes Space and Esc by their names', () => {
    expect(tableKey(press(' '), ' ', free)).toBe('run');
    expect(tableKey(press('Escape'), 'escape', free)).toBe('run');
  });
});

describe('windowKey', () => {
  const nothing = () => undefined;
  const none: Keys = {};
  // The End turn question's keys (V-46).
  const own: Keys = { escape: nothing, e: nothing };
  const top = { gated: false, on: 'top' } as const;
  const over = { gated: false, on: 'over' } as const;
  const under = { gated: false, on: 'under' } as const;
  it.each([
    ['its own key', press('Escape'), own, top, 'run'],
    ['its own letter, with Shift', press('E'), own, top, 'run'],
    ['its own key after a click beside it', press('Escape'), own, under, 'run'],
    ['its own key, from a window over it', press('Escape'), own, over, 'run'],
    ['a repeat of its own key', press('e', { repeat: true }), own, top, 'stop'],
    ['Ctrl+E', press('e', { ctrlKey: true }), own, top, 'leave'],
    ['its own key, stopped by a tutorial step', press('Escape'), own, { ...under, gated: true }, 'leave'],
    ['Esc when it has none', press('Escape'), none, top, 'leave'],
    ['a name every object has', press('toString'), none, top, 'leave'],
    ['Tab', press('Tab'), none, top, 'tab'],
    ['Tab with the focus lost', press('Tab'), none, under, 'tab'],
    ['Tab in a window over it', press('Tab'), none, over, 'leave'],
    ['Alt+Tab', press('Tab', { altKey: true }), none, top, 'leave'],
    ['Space on its own button', press(' '), none, top, 'leave'],
    ['Enter on its own button', press('Enter'), none, top, 'leave'],
    ['Space on a button of the table', press(' '), none, under, 'stop'],
    ['Enter on a button of the table', press('Enter'), none, under, 'stop'],
    ['Enter on a button of the vote over it', press('Enter'), none, over, 'leave'],
    ['a letter', press('a'), none, top, 'leave'],
  ] as const)('%s', (_, e, keys, at, want) => {
    expect(windowKey(e, keys, at)).toBe(want);
  });
});
