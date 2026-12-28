import { describe, expect, it } from 'vitest';
import { noInteract, steadyClicks, type Interact } from './Interact';

// offers is a table where a click on object 1 does what the actions say.
const offers = (does: () => void): Interact => ({
  ...noInteract,
  object: (id) => (id === 1 ? { highlight: 'act', onClick: does } : { why: 'not now' }),
  character: (player, id) => ({ hint: `seat ${String(player)}`, ...(id === 1 ? { onClick: does } : {}) }),
  deck: () => ({ highlight: 'pick', cost: 7, onClick: does }),
});

describe('steadyClicks (37.19)', () => {
  it('gives the same click for new actions, and it does the new one', () => {
    const clicks = steadyClicks();
    const did: string[] = [];
    const drawnClicks = (ui: Interact) => {
      const steady = clicks.steady(ui);
      clicks.now(ui);
      return [steady.object(1).onClick, steady.character(0, 1).onClick, steady.deck('loot').onClick];
    };
    const before = drawnClicks(offers(() => did.push('old')));
    const after = drawnClicks(offers(() => did.push('new')));
    expect(after.every((click, i) => click === before.at(i))).toBe(true);
    for (const click of before) {
      click?.();
    }
    expect(did).toEqual(['new', 'new', 'new']);
  });

  it('gives each card its own click, and none where there is none', () => {
    const clicks = steadyClicks();
    const ui = clicks.steady(offers(() => undefined));
    expect(ui.object(1).onClick).not.toBe(ui.character(0, 1).onClick);
    expect(ui.deck('loot').onClick).not.toBe(ui.deck('treasure').onClick);
    expect(ui.object(2)).toEqual({ why: 'not now' });
    expect(ui.character(1, 2)).toEqual({ hint: 'seat 1' });
    expect(ui.deck('loot')).toMatchObject({ highlight: 'pick', cost: 7 });
  });

  it('does nothing once the table offers nothing', () => {
    const clicks = steadyClicks();
    let did = 0;
    const ui = offers(() => did++);
    clicks.now(ui);
    const click = clicks.steady(ui).object(1).onClick;
    clicks.now(noInteract);
    click?.();
    expect(did).toBe(0);
  });
});
