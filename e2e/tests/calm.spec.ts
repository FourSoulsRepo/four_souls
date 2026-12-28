// Calm (37.16): with reduced motion nothing travels, turns or scales,
// and what an effect tells still shows; at speed "off" nothing keeps
// moving on a table that waits. Sources: the owner's answers to
// questions 10 and 11 of step 37, and the times of
// docs/wiki/Animations.md ("When calm").
import type { Page } from '@playwright/test';
import type { Effect } from '../../frontend/src/playback';
import { expect, test } from './fixtures';
import { setSpeed, startGame } from './game';

interface Report {
  // moved: elements that took a place, size or turn on the way, not
  // only the old one and the new one.
  moved: string[];
  // full: how long the asked element showed at full opacity, in ms.
  full: number;
  // faint: the asked element was seen partly faded.
  faint: boolean;
  // took: how long the effect took, in ms; -1: it never ended.
  took: number;
}
interface W {
  fourSouls: { store: { getState: () => State; setState: (s: object) => void } };
  watchCalm: (all: string, look: string, places: number, over: () => boolean) => Promise<Omit<Report, 'took'>>;
}
interface State {
  big: unknown;
  playing: unknown;
  // The view is patched freely; the server's types are not needed here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  game: any;
  lobby: { table: { you: number } | null };
  receive: (env: unknown) => void;
}

// installWatch gives the page watchCalm: on every frame until over(),
// it notes where each element of all is, its size and its turn.
function installWatch(): void {
  (window as unknown as W).watchCalm = async (all, look, places, over) => {
    const seen = new Map<Element, Set<string>>();
    let full = 0;
    let faint = false;
    let last = performance.now();
    const opacity = (el: Element | null): number => (el ? Number(getComputedStyle(el).opacity) * opacity(el.parentElement) : 1);
    do {
      await new Promise(requestAnimationFrame);
      for (const el of document.querySelectorAll(all)) {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        // Half a pixel hides the rounding of a layout, not a motion.
        const at = [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 2) / 2).join(' ');
        const poses = seen.get(el) ?? new Set();
        poses.add(`${at} | ${cs.transform} ${cs.translate} ${cs.scale} ${cs.rotate}`);
        seen.set(el, poses);
      }
      const now = performance.now();
      const el = look === '' ? null : document.querySelector(look);
      if (el) {
        const o = opacity(el);
        full += o > 0.99 ? now - last : 0;
        faint ||= o > 0.01 && o < 0.99;
      }
      last = now;
    } while (!over());
    const name = (el: Element) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`;
    const moved = [...seen].filter(([, at]) => at.size > places).map(([el, at]) => `${name(el)}: ${String(at.size)} places, ${[...at].slice(0, 3).join(' → ')}`);
    return { moved, full, faint };
  };
}

// calmTable starts a game for two whose first page asks for less motion.
async function calmTable(browser: Parameters<typeof startGame>[0]): Promise<Page> {
  const [page] = await startGame(browser, ['Cal', 'Dot'], { animations: true });
  if (!page) {
    throw new Error('no pages');
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(installWatch);
  return page;
}

// An effect as playback starts it; look is what must be read, ms how
// long it holds the next one, and full how long look must be there in
// full at least.
interface Case {
  name: string;
  ms: number;
  look: string;
  full: number;
  effect: object;
}

const deck = ['deck-monster'];
const slot = ['monster-slot-0'];

// Every effect kind: a new one does not compile without its calm look.
const kinds: Record<Effect['kind'], Case[]> = {
  fly: [
    { name: 'a flight', ms: 800, look: '.effect-fly', full: 350, effect: { from: deck, to: slot, back: 'monster' } },
    { name: 'a flight from the middle', ms: 800, look: '.effect-fly', full: 350, effect: { from: deck, to: slot, back: 'monster', middle: true } },
    { name: 'a starting item', ms: 800, look: '.effect-fly', full: 350, effect: { from: deck, to: slot, back: 'monster', start: true } },
  ],
  place: [{ name: 'a place', ms: 800, look: '.effect-fly', full: 350, effect: { from: deck, to: slot, back: 'monster' } }],
  reveal: [
    { name: 'a reveal', ms: 1500, look: '.effect-center', full: 800, effect: { deck } },
    { name: 'a held reveal', ms: 1500, look: '.effect-center', full: 800, effect: { deck, hold: true } },
  ],
  draw: [
    { name: 'an own draw', ms: 1500, look: '[data-testid="drawn-card"]', full: 700, effect: { from: ['deck-loot'], to: slot, own: true, pace: 1 } },
    { name: "another's draw", ms: 800, look: '', full: 0, effect: { from: ['deck-loot'], to: slot, own: false, pace: 1 } },
  ],
  popup: [{ name: 'a popup', ms: 800, look: '.effect-popup', full: 300, effect: { at: deck, text: '+1', tone: 'good' } }],
  banner: [
    { name: 'a banner', ms: 1100, look: '.effect-banner', full: 500, effect: { text: 'Banner' } },
    { name: 'a long banner', ms: 2200, look: '.effect-banner', full: 1400, effect: { text: 'Banner', long: true } },
  ],
  dice: [
    { name: 'a changed die', ms: 1800, look: '[data-testid="changed-die"][data-face="5"]', full: 500, effect: { value: 5, old: 2, player: 0, label: '2 → 5', source: slot } },
    { name: "a changed die's shot", ms: 1800, look: '[data-testid="roll-shot"]', full: 150, effect: { value: 5, old: 2, player: 0, label: '2 → 5', source: slot } },
    { name: 'a thrown die', ms: 1600, look: '.die-cube', full: 700, effect: { value: 3, thrown: true, player: 0, label: 'Three' } },
    // Two dice: the second starts 0.18 of a throw after the first.
    { name: 'two thrown dice', ms: 1600, look: '.die-cube', full: 700, effect: { value: 3, dice: [3, 4], thrown: true, player: 0, label: 'Seven' } },
  ],
  steal: [{ name: 'a theft', ms: 1500, look: '.effect-good', full: 300, effect: { from: deck, to: slot, amount: 2 } }],
  give: [{ name: 'a gift', ms: 1500, look: '.effect-good', full: 300, effect: { from: deck, to: slot, amount: 3 } }],
  turn: [{ name: 'a turn banner', ms: 1000, look: '.effect-turn-text', full: 700, effect: { text: "Cal's turn", own: true } }],
  played: [{ name: "another's play", ms: 1000, look: '[data-testid="played-pop"]', full: 1500, effect: { who: 'Dot', from: deck, to: slot } }],
  lunge: [{ name: 'an attack', ms: 0, look: '.effect-burst', full: 1500, effect: { from: deck, to: slot, amount: 4, lethal: true } }],
  hits: [
    { name: 'a shot', ms: 600, look: '[data-testid="shot"]', full: 100, effect: { hits: [{ from: deck, to: slot, amount: 2 }] } },
    { name: "a shot's burst", ms: 600, look: '.effect-burst', full: 1500, effect: { hits: [{ from: deck, to: slot, amount: 2, lethal: true }] } },
  ],
  deaths: [{ name: 'a skull', ms: 660, look: '.effect-skull', full: 450, effect: { at: [slot], player: true } }],
  leave: [{ name: 'a card that leaves the game', ms: 500, look: '', full: 0, effect: { at: [slot] } }],
  // It should hold the next effect for 0.6 s (18.14) but holds it for
  // 0.6 ms: found here, in normal play too (37.16, Done).
  sound: [{ name: 'a sound', ms: 0, look: '', full: 0, effect: { sound: 'diceRoll' } }],
  tuck: [{ name: 'a tuck', ms: 1500, look: '.effect-tuck-tag', full: 800, effect: { deck: 'monster', cards: [{ bottom: true }, { bottom: false }], tag: 'Bottom' } }],
};

test('with reduced motion every effect stays in place, can be read, and ends on time', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await calmTable(browser);
  let key = 200_000;
  for (const [kind, cases] of Object.entries(kinds)) {
    for (const { name, ms, look, full, effect } of cases) {
      key++;
      const got = await page.evaluate(
        async ({ kind, look, effect, key }): Promise<Report> => {
          const w = window as unknown as W;
          const { getState, setState } = w.fourSouls.store;
          const card = getState().game?.view.players[0]?.hand?.[0]?.card ?? 'bomb';
          const start = performance.now();
          let took = -1;
          const done = () => {
            took = performance.now() - start;
            setState({ playing: null, placed: [] });
          };
          setState({ playing: { key, scale: 1, effect: { kind, card, ...effect }, done } });
          // Marks outlive their effect; the longest, a big play, 3.4 s.
          const over = () => performance.now() - start > 6000 || (took >= 0 && getState().big === null && !document.querySelector('.effects-trail > *'));
          const seen = await w.watchCalm('.effects *, .effects-trail *, main.game, main.game .card', look, 1, over);
          return { ...seen, took };
        },
        { kind, look, effect, key },
      );
      expect.soft(got.moved, `${name}: nothing moves`).toEqual([]);
      expect.soft(got.took, `${name}: not early`).toBeGreaterThan(ms - 50);
      expect.soft(got.took, `${name}: on time`).toBeLessThan(ms + 600);
      if (look !== '') {
        expect.soft(got.full, `${name}: long enough to read`).toBeGreaterThan(full);
      }
    }
  }
});

test('with reduced motion the view changes in place: cards, stack rows, icons, a flip', async ({ browser }) => {
  const page = await calmTable(browser);
  // change draws a view the patch made from the last, and watches it.
  // An element may be at its old place or its new one, never between.
  const change = (patch: string, look: string) =>
    page.evaluate(
      async ({ patch, look }) => {
        const w = window as unknown as W;
        const s = w.fourSouls.store.getState();
        const game = structuredClone(s.game);
        const you = s.lobby.table?.you;
        const me = game.view.players.find((p: { id: number }) => p.id === you);
        const other = game.view.players.find((p: { id: number }) => p.id !== you);
        // eslint-disable-next-line @typescript-eslint/no-implied-eval
        new Function('view', 'me', 'other', patch)(game.view, me, other);
        s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
        const start = performance.now();
        return w.watchCalm('main.game [data-zone], main.game .card, .card-source, .stack li, .hand-card, .hidden-back', look, 2, () => performance.now() - start > 1200);
      },
      { patch, look },
    );
  const row = (id: number, card: string) =>
    `{ id: ${String(id)}, kind: 0, card: '${card}', source: ${String(id + 9000)}, controller: other.id, player: other.id, target: { object: 0, player: -1 }, ability: { card: '', index: 0 }, roll_for: { card: '', index: 0 } }`;
  const steps: [name: string, patch: string, look: string][] = [
    ['a new card', `view.monsters[1].top = { ...view.monsters[1].top, id: 9200 };`, '[data-zone="obj-9200"]'],
    ['the first stack row', `view.stack = [${row(501, 'bomb')}];`, ''],
    ['a new stack row', `view.stack = [...view.stack, ${row(502, 'fly')}];`, '[data-stack="502"]'],
    ['a stack row leaves', `view.stack = view.stack.slice(0, 1);`, ''],
    ['the last stack row leaves', `view.stack = [];`, ''],
    ['an effect icon', `me.sources = [{ card: 'bomb', stat: 'atk', amount: 1, lasts: 'turn' }, { card: 'fly', stat: 'atk', amount: 1, lasts: 'next_roll' }]; me.character.stats = { ...me.character.stats, sources: me.sources };`, '.card-source'],
    ['the icons leave', `delete me.sources; delete me.character.stats.sources;`, '.card-source'],
    [
      'a card turns to its other side',
      `const c = window.fourSouls.store.getState().cards; const at = me.character.card; c.set('other_side', { ...c.get(at), ref: 'other_side', front: at }); me.character.card = 'other_side';`,
      '.card.flip-out, .card.flip-in',
    ],
    // From four cards on the hand is a fan, which turns its cards.
    ['a hand of six', `me.hand = [1, 2, 3, 4, 5, 6].map((i) => ({ ...me.hand[0], id: 9300 + i }));`, ''],
    ['the hand closes up', `me.hand = me.hand.slice(2);`, ''],
  ];
  for (const [name, patch, look] of steps) {
    const got = await change(patch, look);
    expect.soft(got.moved, name).toEqual([]);
    if (look !== '') {
      expect.soft(got.faint, `${name}: fades`).toBe(true);
    }
  }
});

test('with reduced motion the Play group fades, and the menu buttons do not slide', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?fake&nosplash');
  await expect(page.locator('.menu:not(.unready) .menu-buttons')).toBeVisible();
  await page.evaluate(installWatch);
  for (const open of [true, false]) {
    const got = await page.evaluate(async () => {
      document.querySelector<HTMLElement>('.menu-buttons > button')?.click();
      const start = performance.now();
      return (window as unknown as W).watchCalm('.menu-buttons, .menu-buttons *', '.menu-group', 2, () => performance.now() - start > 700);
    });
    expect.soft(got.moved, open ? 'opens' : 'closes').toEqual([]);
    expect.soft(got.faint, open ? 'fades in' : 'fades out').toBe(true);
  }
});

// The halos and loops of a table that waits (FR-47).
const loops = ['.board.my-move::before', '.hand-card.usable > .drag-tilt::after', '.prompt-banner.mine::before', '.stack-pass.answer::before', '.end-turn-slot.idle::before', '.throw-button::before'];

for (const calm of ['off', 'reduced motion', 'neither'] as const) {
  test(`a waiting table ${calm === 'neither' ? 'glows and breathes' : 'stands still and still glows'}: ${calm}`, async ({ browser }) => {
    const [page] = await startGame(browser, ['Eli', 'Fay'], { animations: true });
    if (!page) {
      throw new Error('no pages');
    }
    if (calm === 'reduced motion') {
      await page.emulateMedia({ reducedMotion: 'reduce' });
    }
    if (calm === 'off') {
      await setSpeed(page, 'off');
    }
    // The three waits: a prompt with plays left, a done turn, a throw of
    // the player's own; and the other player's throw.
    const waits = [
      `view.waiting = { kind: 1, player: you }; view.turn = { ...view.turn, active: you }; view.stack = [{ id: 501, kind: 0, card: 'bomb', source: 9301, controller: other.id, player: other.id, target: { object: 0, player: -1 }, ability: { card: '', index: 0 }, roll_for: { card: '', index: 0 } }]; game.allowed = [{ player: you, kind: 0 }, { player: you, kind: 3, objects: [me.hand[0].id] }];`,
      `view.waiting = { kind: 1, player: you }; view.turn = { ...view.turn, active: you }; view.stack = []; game.allowed = [{ player: you, kind: 0 }, { player: you, kind: 1 }];`,
      `view.waiting = { kind: 6, player: you, text: { key: 'ask.throw' } }; game.allowed = [{ player: you, kind: 9 }];`,
      `view.waiting = { kind: 6, player: other.id }; game.allowed = [];`,
    ];
    const lit = new Set<string>();
    const running = new Set<string>();
    // moves: the halos with a motion of their own, ended or not.
    const moves = new Set<string>();
    for (const wait of waits) {
      await page.evaluate((wait) => {
        const s = (window as unknown as W).fourSouls.store.getState();
        const game = structuredClone(s.game);
        const you = s.lobby.table?.you;
        const me = game.view.players.find((p: { id: number }) => p.id === you);
        const other = game.view.players.find((p: { id: number }) => p.id !== you);
        // eslint-disable-next-line @typescript-eslint/no-implied-eval
        new Function('view', 'me', 'other', 'you', 'game', wait)(game.view, me, other, you, game);
        s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
      }, wait);
      // What came with the view has played by then: the longest, the
      // big card of another's play, leaves 3.4 s after it shows.
      await expect.poll(() => page.evaluate(() => (window as unknown as W).fourSouls.store.getState().playing)).toBeNull();
      await page.waitForTimeout(1500);
      const now = await page.evaluate((loops) => {
        const style = (l: string) => {
          const [host = '', pseudo] = l.split('::');
          const el = document.querySelector(host);
          return el && getComputedStyle(el, `::${pseudo ?? ''}`);
        };
        const lit = loops.filter((l) => Number(style(l)?.opacity ?? 0) > 0.3);
        const moves = lit.filter((l) => style(l)?.animationName !== 'none');
        const running = document
          .getAnimations()
          .filter((a) => a.playState === 'running')
          .map((a) => {
            const e = a.effect as KeyframeEffect;
            return `${e.target?.getAttribute('class') ?? ''}${e.pseudoElement ?? ''}`;
          });
        return { lit, moves, running };
      }, loops);
      now.lit.forEach((l) => lit.add(l));
      now.moves.forEach((l) => moves.add(l));
      now.running.forEach((r) => running.add(r));
    }
    // Every halo shows, moving or not.
    expect([...lit].sort()).toEqual([...loops].sort());
    expect([...moves].sort()).toEqual(calm === 'neither' ? [...loops].sort() : []);
    if (calm === 'neither') {
      expect([...running].join('\n')).toMatch(/throw-shake/);
      // The board's pulse has ended; the rest go on.
      expect(running.size).toBeGreaterThanOrEqual(loops.length - 1);
    } else {
      expect([...running]).toEqual([]);
    }
  });
}
