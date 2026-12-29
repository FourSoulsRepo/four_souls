// Event playback and animations (7.6). Every game here plays with
// animations on: they are what each test checks (22.6).
import type { Page } from '@playwright/test';
import type { GameEvent, Intent as SentIntent } from '../../frontend/src/protocol';
import { expect, test } from './fixtures';
import { feel } from '../../frontend/src/feel';
import { startGame, untilCardsStill } from './game';
import { shot, shotWhen } from './shot';
import { tr } from './locale';
import { activePage, click, endTurn, endTurnButton, Intent, may, otherPage, Purpose, seen, settle, tablePicks, turnAction, until, untilIdle, untilPick } from './turn';
import { box } from './boxes';
import { listenSounds, playedSounds } from './spy';
import { feed, record, recordEach, recordEffects } from './feed';

// Spot is an element's centre and width as it joined the page, for
// recordEach: where a flight starts.
interface Spot {
  x: number;
  y: number;
  w: number;
}

const spot = (el: Element): Spot => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
};

// textOf is an element's text, for recordEach.
const textOf = (el: Element) => el.textContent;

// opacityOf is how much an element shows, for recordEach.
const opacityOf = (el: Element) => Number(getComputedStyle(el).opacity);

// kinds are the kinds of the effects played, in order.
async function kinds(effects: Awaited<ReturnType<typeof recordEffects>>): Promise<string[]> {
  return (await effects()).map((e) => e.kind);
}

// ended waits until playback is over and every mark it left has gone.
async function ended(page: Page): Promise<void> {
  await untilIdle([page]);
  await expect(page.locator('.effects, .effects-trail > *')).toHaveCount(0);
}

// thrownBox is where the i-th thrown die is now.
function thrownBox(page: Page, i: number) {
  return page.getByTestId('thrown-die').nth(i).boundingBox();
}

test('the animation speed setting survives a restart', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await page.getByLabel(tr('settings.animations')).selectOption('fast');
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(page.getByRole('status')).toHaveText(tr('settings.saved'));
  await page.reload();
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(page.getByLabel(tr('settings.animations'))).toHaveValue('fast');
});

test('a fast burst of updates plays in order and ends on the last one', async ({ browser }) => {
  const [kai] = await startGame(browser, ['Kai', 'Lu'], { animations: true });
  if (!kai) {
    throw new Error('no pages');
  }
  // Mark one card: if updates redrew the table from scratch, the mark
  // would be gone and every card would pop in again.
  const character = kai.locator('.player-bottom .player-cards > .card').first();
  await character.evaluate((el) => el.setAttribute('data-mark', 'kept'));
  // Replay the current view 5 times as new turns, each with a dice roll
  // and a looted card, as fast as the page takes them. What a longer
  // burst drops is a unit test (playback.test.ts); here the table must
  // keep its cards too (FR-98).
  const shown = await recordEach(kai, '[data-testid="thrown-die"] .die, [data-testid="drawn-card"]', (el) => el.getAttribute('aria-label') ?? 'draw');
  await feed(kai, (game, _, send) => {
    const { you } = window.fourSouls.atTable().lobby.table;
    for (let n = 2; n <= 6; n++) {
      game.view.turn.number = n;
      game.events = [
        { kind: 'dice_rolled', player: you, amount: (n % 6) + 1, label: { key: 'event.roll' } },
        { kind: 'looted', player: you, object: 1000 + n },
      ];
      send();
    }
  });
  // Let the dice settle for the picture.
  await shotWhen(kai.getByTestId('effect-dice'), 'effect-dice', 300);
  await ended(kai);
  // Each update's throw, then its draw, in the order they came (V-08).
  expect(await shown()).toEqual([3, 4, 5, 6, 1].flatMap((n) => [tr('dice.rolled', { n }), 'draw']));
  await expect(kai.getByRole('main', { name: tr('game.turn', { n: 6 }) })).toBeVisible();
  await expect(character).toHaveAttribute('data-mark', 'kept');
  await expect(character).toHaveCSS('opacity', '1');
});

// holdThrow pauses each part of a throw as it starts, so a test can step
// through it; else a slow test finds the die gone (40.6). The clatter
// keeps real time.
async function holdThrow(page: Page): Promise<void> {
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
      const a = animate.apply(this, args);
      if (this.closest('[data-testid="effect-dice"]')) {
        a.pause();
      }
      return a;
    };
  });
}

test('a thrown die falls, bounces and lands on the engine\'s value (15.62)', async ({ browser }) => {
  const [mira] = await startGame(browser, ['Mira', 'Noor'], { animations: true });
  if (!mira) {
    throw new Error('no pages');
  }
  await listenSounds(mira);
  await holdThrow(mira);
  // Replay the view with one fresh attack roll of a 4.
  await feed(mira, (game) => {
    const s = window.fourSouls.store.getState();
    const you = s.lobby.table?.you ?? 0;
    game.events = [{ kind: 'dice_rolled', player: you, amount: 4, label: { key: 'event.attack_roll' } }];
  });
  const thrown = mira.getByTestId('thrown-die');
  await expect(thrown).toBeAttached();
  // The die is a cube of six faces (15.69); only the cube is named.
  await expect(thrown.locator('.die-face')).toHaveCount(6);
  // The faces meet edge to edge, with no holes at the corners (19.40).
  await expect(thrown.locator('.die-face').first()).toHaveCSS('border-top-left-radius', '0px');
  await expect(thrown.getByRole('img')).toHaveAttribute('aria-label', tr('dice.rolled', { n: 4 }));
  // seek holds the throw at a part of its length: the fall, the cube's
  // turn, its shadow and the label.
  const effect = mira.getByTestId('effect-dice');
  const seek = (at: number) =>
    effect.evaluate((el, part) => {
      for (const a of el.getAnimations({ subtree: true })) {
        a.pause();
        a.currentTime = part * Number(a.effect?.getTiming().duration ?? 0);
      }
    }, at);
  // In the air: still falling, well above where it lands. The die says
  // the engine's value from the start.
  await seek(0.15);
  const air = await thrown.boundingBox();
  const middle = (mira.viewportSize()?.height ?? 0) / 2;
  expect(air && air.y + air.height / 2).toBeLessThan(middle - 100);
  await expect(thrown.locator('.die')).toHaveAttribute('aria-label', tr('dice.rolled', { n: 4 }));
  await shot(mira, 'dice-in-air');
  // Landed: it lies still in the middle, with the roll's name below.
  await seek(0.75);
  const landed = await thrown.boundingBox();
  expect(landed && Math.abs(landed.y + landed.height / 2 - middle)).toBeLessThan(80);
  await expect(mira.getByTestId('effect-dice')).toContainText(tr('event.attack_roll'));
  await expect(thrown.locator('.die')).toHaveAttribute('aria-label', tr('dice.rolled', { n: 4 }));
  await shot(mira, 'dice-landed');
  // It clattered on the table as it landed (15.69): wait for it before
  // the throw ends, or the ended effect takes its timer along (19.34).
  await expect.poll(() => playedSounds(mira)).toEqual(['/cardimg/assets/sounds/dice-roll.mp3']);
  await effect.evaluate((el) => {
    for (const a of el.getAnimations({ subtree: true })) {
      a.play();
    }
  });
  await expect(mira.locator('.effects')).toHaveCount(0);
  expect(await playedSounds(mira)).toEqual(['/cardimg/assets/sounds/dice-roll.mp3']);
});

test('a roll of several dice throws every die, each with its clatter (19.39)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  await holdThrow(ola);
  // Replay the view with a reroll of 4 dice, as Mutant Spider's.
  await feed(ola, (game) => {
    const s = window.fourSouls.store.getState();
    const you = s.lobby.table?.you ?? 0;
    game.events = [{ kind: 'dice_rolled', player: you, amount: 2, dice: [2, 6, 3, 5], text: 'reroll' }];
  });
  const effect = ola.getByTestId('effect-dice');
  await expect(effect).toBeAttached();
  const thrown = ola.getByTestId('thrown-die');
  // Each die clatters as it lands, one after another, in real time.
  await expect.poll(() => playedSounds(ola)).toEqual(Array(4).fill('/cardimg/assets/sounds/dice-roll.mp3'));
  // At one moment the first die lies still while the last still falls.
  await effect.evaluate((el) => {
    for (const a of el.getAnimations({ subtree: true })) {
      a.pause();
      a.currentTime = 0.5 * Number(a.effect?.getTiming().duration ?? 0);
    }
  });
  const [first, last] = await Promise.all([thrownBox(ola, 0), thrownBox(ola, 3)]);
  expect(first && last && first.y - last.y).toBeGreaterThan(20);
  await shot(ola, 'dice-many-falling');
  // Hold every die three quarters into its own fall: all have landed.
  await effect.evaluate((el) => {
    for (const a of el.getAnimations({ subtree: true })) {
      const t = a.effect?.getTiming();
      a.pause();
      a.currentTime = Number(t?.delay ?? 0) + 0.75 * Number(t?.duration ?? 0);
    }
  });
  await shot(ola, 'dice-many-landed');
  await expect(thrown).toHaveCount(4);
  const labels = await thrown.locator('.die').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  expect(labels).toEqual([2, 6, 3, 5].map((n) => tr('dice.rolled', { n })));
  // They land in a row in the middle, none on another.
  const boxes = await thrown.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  for (let i = 1; i < boxes.length; i++) {
    const [a, b] = [boxes[i - 1], boxes[i]];
    expect(a && b && b.left - a.right).toBeGreaterThan(0);
    expect(a && b && Math.abs(a.top - b.top)).toBeLessThan(1);
  }
  await expect(effect).toContainText(tr('dice.reroll'));
  await effect.evaluate((el) => {
    for (const a of el.getAnimations({ subtree: true })) {
      a.play();
    }
  });
  await expect(ola.locator('.effects')).toHaveCount(0);
  expect(await playedSounds(ola)).toHaveLength(4);
});

// attack replays the view with one hit of the own character on the
// first monster, whose HP is amount lower after it (at least 0), or
// left when given. cents: the player then gains that many, in the same
// update (20.4).
async function attack(page: Page, amount = 1, left?: number, cents = 0): Promise<{ character: number; monster: number; hp: number }> {
  return feed(page, (game, [amount, left, cents]) => {
    const store = window.fourSouls.store;
    const s = store.getState();
    const you = s.lobby.table?.you ?? 0;
    const character = game.view.players.find((p) => p.id === you)?.character;
    const monster = game.view.monsters?.find((m) => m.top?.stats)?.top;
    if (!character || !monster?.stats) {
      throw new Error('no game');
    }
    const hp = monster.stats.hp;
    monster.stats.hp = left ?? Math.max(hp - amount, 0);
    game.events = [
      { kind: 'damaged', player: -1, object: monster.id, amount, source: character.id, text: 'combat' },
      ...(cents > 0 ? [{ kind: 'gained_cents', player: you, amount: cents }] : []),
    ];
    return { character: character.id, monster: monster.id, hp };
  }, [amount, left, cents] as const);
}

// listenShakes records the id of every shake started from now on, in
// window.shakes (20.3). Call it once per page; forget empties the list.
async function listenShakes(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { shakes: string[] };
    w.shakes = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
      const a = animate.apply(this, args);
      if (a.id.endsWith('shake')) {
        w.shakes.push(a.id);
      }
      return a;
    };
  });
}

function shakes(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { shakes: string[] }).shakes);
}

// holdShakes pauses the cards' and the table's shakes at a part of
// their time, for a screenshot.
async function holdShakes(page: Page, part: number): Promise<void> {
  await page.evaluate((part) => {
    for (const a of document.getAnimations()) {
      if (a.id.endsWith('shake')) {
        a.pause();
        a.currentTime = part * Number(a.effect?.getTiming().duration ?? 0);
      }
    }
  }, part);
}

// holdTrail pauses every animation of the effect layer as it starts,
// so a test steps through them; releaseTrail plays them all again.
async function holdTrail(page: Page): Promise<void> {
  await page.evaluate(() => {
    const seen = new WeakSet<Animation>();
    const mo = new MutationObserver(() => {
      for (const a of document.querySelector('.effects-trail')?.getAnimations({ subtree: true }) ?? []) {
        if (!seen.has(a)) {
          seen.add(a);
          a.pause();
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    (window as unknown as { releaseTrail: () => void }).releaseTrail = () => {
      mo.disconnect();
      for (const a of document.querySelector('.effects-trail')?.getAnimations({ subtree: true }) ?? []) {
        a.play();
      }
    };
  });
}

// seek sets the trail's animations with this id to a part of their
// time; "finish" ends them.
async function seek(page: Page, id: string, part: number | 'finish'): Promise<void> {
  await page.evaluate(
    ({ id, part }) => {
      for (const a of document.querySelector('.effects-trail')?.getAnimations({ subtree: true }) ?? []) {
        if (a.id !== id) {
          continue;
        }
        if (part === 'finish') {
          a.finish();
        } else {
          a.currentTime = part * Number(a.effect?.getTiming().duration ?? 0);
        }
      }
    },
    { id, part },
  );
}

// burstPart is a time of the burst, in seconds, as a part of its own
// (20.4): it grows, holds and fades in hold + fade.
function burstPart(seconds: number): number {
  return seconds / (feel.burst.hold + feel.burst.fade);
}

// moved is how far an element's animation has moved it from home.
function moved(page: Page, testid: string): Promise<number> {
  return page.getByTestId(testid).evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return Math.hypot(m.e, m.f);
  });
}

test('an attack strikes fast, hits on contact and settles back (20.2, 20.19)', async ({ browser }) => {
  const [vee] = await startGame(browser, ['Vee', 'Wyn'], { animations: true });
  if (!vee) {
    throw new Error('no pages');
  }
  await listenSounds(vee);
  await holdTrail(vee);
  const ids = await attack(vee);
  const character = vee.locator(`[data-zone="obj-${String(ids.character)}"]`);
  const monster = vee.locator(`[data-zone="obj-${String(ids.monster)}"]`);
  // A copy of the attacker moves; the attacker waits hidden at home.
  // The target stays, seen, in its place (20.19).
  await expect(vee.getByTestId('lunge')).toBeVisible();
  await expect(character).toBeHidden();
  await expect(monster).toBeVisible();
  const home = await box(monster);
  const { windup, strike } = feel.lunge;
  const go = windup + strike;
  // Windup: the attacker lifts; no hit yet.
  await seek(vee, 'strike', windup / go);
  expect(await moved(vee, 'lunge')).toBeGreaterThan(0);
  await expect(vee.getByTestId('burst')).toHaveCount(0);
  await shot(vee, 'attack-windup');
  // Half way through the strike the attacker flies, the target does not
  // move, and still no hit: it comes after the strike starts, not before.
  await seek(vee, 'strike', (windup + strike / 2) / go);
  expect(await box(monster)).toEqual(home);
  await expect(vee.getByTestId('burst')).toHaveCount(0);
  expect(await playedSounds(vee)).toEqual([]);
  // Contact: the strike's end lands the hit with its sound. The target
  // is still home; the attacker overlaps it, short of its centre.
  await seek(vee, 'strike', 'finish');
  await expect(vee.getByTestId('burst')).toHaveText('−1');
  expect(await playedSounds(vee)).toEqual(['/cardimg/assets/sounds/attack-hit-1.mp3']);
  // The hit's shake (20.3) may push the target a little, and a lethal
  // hit jitters the whole table; no more: it never flies (19.132).
  const shaken = await box(monster);
  const push = (feel.hit.push[0] ?? 0) * feel.hit.reach + feel.table.reach + 0.01;
  expect(Math.hypot(shaken.x - home.x, shaken.y - home.y)).toBeLessThanOrEqual(push);
  const hit = await box(vee.getByTestId('lunge'));
  const overlaps = hit.x < home.x + home.width && home.x < hit.x + hit.width && hit.y < home.y + home.height && home.y < hit.y + hit.height;
  expect(overlaps).toBe(true);
  const centre = (r: typeof home) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
  expect(Math.hypot(centre(hit).x - centre(home).x, centre(hit).y - centre(home).y)).toBeGreaterThan(0.25 * Math.min(home.width, home.height));
  await seek(vee, 'settle', 0);
  await seek(vee, 'burst', burstPart(0.05));
  await shot(vee, 'attack-contact');
  // Settle: both ease back home, fast at first, as the burst grows past
  // its full size (20.4).
  const at = 0.15 * feel.burst.grow;
  await seek(vee, 'settle', at / feel.lunge.settle);
  await seek(vee, 'burst', burstPart(at));
  await shot(vee, 'attack-settle');
  await vee.evaluate(() => {
    (window as unknown as { releaseTrail: () => void }).releaseTrail();
  });
  await expect(monster.getByLabel(tr('badge.hp', { n: ids.hp - 1 }))).toBeVisible();
  await expect(vee.locator('.effects-trail > *')).toHaveCount(0);
  await expect(character).toBeVisible();
  await expect(monster).toBeVisible();
});

test('with reduced motion an attack hits in place (20.2)', async ({ browser }) => {
  const [vee] = await startGame(browser, ['Vee', 'Wyn'], { animations: true });
  if (!vee) {
    throw new Error('no pages');
  }
  await vee.emulateMedia({ reducedMotion: 'reduce' });
  await listenSounds(vee);
  await listenShakes(vee);
  const marks = await recordEach(vee, '[data-testid="lunge"], [data-testid="burst"]', (el) => (el.getAttribute('data-testid') === 'burst' ? el.textContent : 'lunge'));
  const ids = await attack(vee, 4);
  await untilIdle([vee]);
  // The number alone: no copy of the attacker flew.
  expect(await marks()).toEqual(['−4']);
  expect(await playedSounds(vee)).toEqual(['/cardimg/assets/sounds/attack-hit-3.mp3']);
  // A large, lethal hit, but nothing shakes (20.3).
  expect(await shakes(vee)).toEqual([]);
  const monster = vee.locator(`[data-zone="obj-${String(ids.monster)}"]`);
  await expect(monster.getByLabel(tr('badge.hp', { n: Math.max(ids.hp - 4, 0) }))).toBeVisible();
});

// forget empties the lists of played sounds and started shakes.
async function forget(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { played: string[]; shakes: string[] };
    w.played = [];
    w.shakes = [];
  });
}

// hitAndShoot plays an attack of amount, holds the trail, and shoots
// the contact with the shakes a fifth through, at their widest.
async function hitAndShoot(page: Page, amount: number, name: string, left?: number): Promise<{ hp: number; size: string; width: number }> {
  await forget(page);
  await holdTrail(page);
  const ids = await attack(page, amount, left);
  await expect(page.getByTestId('lunge')).toBeVisible();
  await seek(page, 'strike', 'finish');
  await expect(page.getByTestId('burst')).toHaveText(`−${String(amount)}`);
  await seek(page, 'settle', 0);
  await seek(page, 'burst', burstPart(feel.burst.grow));
  await holdShakes(page, 0.2);
  await shot(page, name);
  const burst = page.getByTestId('burst');
  const size = (await burst.getAttribute('data-size')) ?? '';
  const width = (await burst.boundingBox())?.width ?? 0;
  await page.evaluate(() => {
    (window as unknown as { releaseTrail: () => void }).releaseTrail();
    for (const a of document.getAnimations()) {
      if (a.id.endsWith('shake')) {
        a.play();
      }
    }
  });
  await expect(page.locator('.effects-trail > *')).toHaveCount(0);
  return { hp: ids.hp, size, width };
}

test('a bigger hit looks and sounds bigger (20.3)', async ({ browser }) => {
  const [vee] = await startGame(browser, ['Vee', 'Wyn'], { animations: true });
  if (!vee) {
    throw new Error('no pages');
  }
  await listenSounds(vee);
  await listenShakes(vee);
  // 1 damage: the small burst and sound; the near cards push a little.
  const small = await hitAndShoot(vee, 1, 'hit-size-1');
  expect(small.size).toBe('1');
  expect(await playedSounds(vee)).toEqual(['/cardimg/assets/sounds/attack-hit-1.mp3']);
  const near = await shakes(vee);
  expect(near.filter((id) => id === 'hit-shake').length).toBeGreaterThan(0);
  // The table shakes only when the hit kills.
  expect(near.includes('table-shake')).toBe(small.hp <= 1);
  // 4 damage: the large burst and sound; this one kills.
  const large = await hitAndShoot(vee, 4, 'hit-size-3', 0);
  expect(large.size).toBe('3');
  expect(large.width).toBeGreaterThan(small.width * 1.3);
  expect(await playedSounds(vee)).toEqual(['/cardimg/assets/sounds/attack-hit-3.mp3']);
  const big = await shakes(vee);
  expect(big).toContain('hit-shake');
  expect(big).toContain('table-shake');
});

test('damage from a card hits every target at once and reddens their HP', async ({ browser }) => {
  const [mo] = await startGame(browser, ['Mo', 'Nia'], { animations: true });
  if (!mo) {
    throw new Error('no pages');
  }
  await listenSounds(mo);
  // Each mark as it comes: its text, where it is, and n, how many of its
  // kind are on the page then.
  const marks = await recordEach(mo, '[data-testid="shot"], [data-testid="burst"]', (el) => {
    const kind = el.getAttribute('data-testid') ?? '';
    return { kind, text: el.textContent, x: Number.parseFloat((el as HTMLElement).style.left), y: Number.parseFloat((el as HTMLElement).style.top), n: document.querySelectorAll(`[data-testid="${kind}"]`).length };
  });
  const places = await mo.evaluate(() => {
    const s = window.fourSouls.atTable();
    const me = s.game.view.players.find((p) => p.id === s.lobby.table.you)?.character.id;
    const tops = (s.game.view.monsters ?? []).flatMap((m) => (m.top?.stats ? [m.top.id] : [])).slice(0, 2);
    return [...tops, me].map((id) => {
      const r = document.querySelector(`[data-zone="obj-${String(id)}"]`)?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    });
  });
  // The own character's ability deals 1 damage to two monsters and to
  // its own player.
  const ids = await feed(mo, (game) => {
    const s = window.fourSouls.atTable();
    const you = s.lobby.table.you;
    const me = game.view.players.find((p) => p.id === you);
    const tops = (game.view.monsters ?? []).flatMap((m) => (m.top?.stats ? [m.top] : [])).slice(0, 2);
    if (!me || tops.length < 2) {
      throw new Error('no game');
    }
    const hps = tops.map((t) => t.stats?.hp ?? 0);
    const events: GameEvent[] = tops.map((t) => {
      if (t.stats) {
        t.stats.hp -= 1;
      }
      t.damage = 1;
      return { kind: 'damaged', player: -1, object: t.id, amount: 1, source: me.character.id };
    });
    me.hp -= 1;
    me.character.damage = 1;
    events.push({ kind: 'damaged', player: you, amount: 1, source: me.character.id });
    game.events = events;
    return { character: me.character.id, monsters: tops.map((t) => t.id), hps };
  });
  if (process.env.SCREENSHOTS) {
    await mo.getByTestId('shot').first().waitFor();
    // Hold the shots on their way for the picture.
    await mo.evaluate(() => {
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = 0.6 * Number(a.effect?.getTiming().duration ?? 0);
      }
    });
    await shot(mo, 'damage-shots');
    await mo.evaluate(() => {
      for (const a of document.getAnimations()) {
        a.play();
      }
    });
  }
  // The bursts pop.
  await shotWhen(mo.getByTestId('burst'), 'damage-bursts', 200);
  await untilIdle([mo]);
  // A shot flies from the source, the character, to each target; then
  // every target bursts, all at once.
  const seen = await marks();
  expect(seen.map((m) => [m.kind, m.text, m.n])).toEqual([...Array<unknown>(3).fill(['shot', '', 3]), ...Array<unknown>(3).fill(['burst', '−1', 3])]);
  for (const [i, m] of seen.entries()) {
    const at = m.kind === 'shot' ? places[2] : places[i - 3];
    expect(at && Math.hypot(m.x - at.x, m.y - at.y), `${m.kind} ${String(i)}`).toBeLessThan(1);
  }
  // One fireball for all shots: the cast as they leave, the impact as
  // they land.
  expect(await playedSounds(mo)).toEqual(['/cardimg/assets/sounds/effect-cast.mp3', '/cardimg/assets/sounds/effect-impact.mp3']);
  for (const [i, id] of ids.monsters.entries()) {
    const health = mo.locator(`[data-zone="obj-${String(id)}"]`).getByLabel(tr('badge.hp', { n: (ids.hps[i] ?? 0) - 1 }));
    await expect(health).toHaveClass(/hurt/);
  }
  await expect(mo.locator(`[data-zone="obj-${String(ids.character)}"] .card-hp`)).toHaveClass(/hurt/);
  // The red health is the damage mark; no corner mark.
  await expect(mo.locator(`[data-zone="obj-${String(ids.character)}"] .card-damage`)).toHaveCount(0);
  await expect(mo.locator('.effects-trail > *')).toHaveCount(0);
  await shot(mo, 'damage-red-hp');
});

test('the damage number stays while the next effect plays, and stacks on its card (20.4)', async ({ browser }) => {
  const [vee] = await startGame(browser, ['Vee', 'Wyn'], { animations: true });
  if (!vee) {
    throw new Error('no pages');
  }
  await holdTrail(vee);
  // Each popup, and the damage numbers on the page as it comes.
  const popups = await recordEach(vee, '.effect-popup', (el) => ({ text: el.textContent, numbers: [...document.querySelectorAll('[data-testid="burst"]')].map((b) => b.textContent) }));
  // An attack, then a gain of cents in the same update.
  const ids = await attack(vee, 1, undefined, 3);
  await expect(vee.getByTestId('lunge')).toBeVisible();
  await seek(vee, 'strike', 'finish');
  const number = vee.getByTestId('burst');
  await expect(number).toHaveText('−1');
  // The number is held where it starts, yet playback goes on: the next
  // effect plays while it shows. It stays 3 s in all.
  await untilIdle([vee]);
  expect(await popups()).toEqual([{ text: '+3¢', numbers: ['−1'] }]);
  await expect(number).toHaveCount(1);
  const { grow, hold, fade } = feel.burst;
  expect(await number.evaluate((el) => el.getAnimations()[0]?.effect?.getTiming().duration)).toBe((hold + fade) * 1000);
  await seek(vee, 'burst', burstPart(grow));
  await shot(vee, 'damage-number-stays');
  // Two more hits on the same card, while its first number shows: the
  // numbers stack, none on another.
  await feed(vee, (game, monster) => {
    game.events = [1, 2].map(() => ({ kind: 'damaged', player: -1, object: monster, amount: 1 }));
  }, ids.monster);
  await expect(number).toHaveCount(3);
  await seek(vee, 'burst', burstPart(grow));
  const boxes = await number.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      const apart = a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5 || a.right <= b.left + 0.5 || b.right <= a.left + 0.5;
      expect(apart).toBe(true);
    }
  }
  await shot(vee, 'damage-number-stack');
  await vee.evaluate(() => {
    (window as unknown as { releaseTrail: () => void }).releaseTrail();
  });
  await expect(vee.locator('.effects-trail > *')).toHaveCount(0);
});

test('a dying monster gets a skull before it leaves', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  const id = await ola.evaluate(() => window.fourSouls.inGame().game.view.monsters?.find((m) => m.top?.stats)?.top?.id ?? 0);
  const monster = ola.locator(`[data-zone="obj-${String(id)}"]`);
  // Each skull, how far it is from the monster's middle, and if the
  // monster still shows as it comes.
  const skulls = await recordEach(
    ola,
    '[data-testid="skull"]',
    (el, id) => {
      const dying = document.querySelector(`[data-zone="obj-${String(id)}"]`);
      const [a, b] = [el.getBoundingClientRect(), dying?.getBoundingClientRect()];
      return { there: dying?.checkVisibility({ visibilityProperty: true, opacityProperty: true }), off: b ? Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) : NaN };
    },
    id,
  );
  await feed(ola, (game) => {
    const slot = game.view.monsters?.find((m) => m.top?.stats);
    const top = slot?.top;
    if (!slot || !top) {
      throw new Error('no game');
    }
    slot.top = undefined;
    game.events = [{ kind: 'died', player: -1, object: 999, card: top.card, prev: top.id }];
  });
  // The skull pops.
  await shotWhen(ola.getByTestId('skull'), 'death-skull', 250);
  await untilIdle([ola]);
  const over = await skulls();
  expect(over.map((s) => s.there)).toEqual([true]);
  expect(over[0]?.off).toBeLessThan(2);
  await expect(monster).toHaveCount(0);
  await expect(ola.locator('.effects-trail > *')).toHaveCount(0);
});

test('a deck attack places the monster in its slot before the attack roll', async ({ browser }) => {
  const [dax] = await startGame(browser, ['Dax', 'Ivo'], { animations: true });
  if (!dax) {
    throw new Error('no pages');
  }
  // Each die, and where the card that flew to the first slot lies then,
  // from that slot's place.
  const dice = await recordEach(dax, '[data-testid="thrown-die"]', () => {
    const slot = document.querySelector('[data-zone="monster-slot-0"] [data-zone^="obj-"]')?.getBoundingClientRect();
    return [...document.querySelectorAll('[data-testid="placed"]')].map((el) => {
      const r = el.getBoundingClientRect();
      return slot ? { x: Math.abs(r.x - slot.x), y: Math.abs(r.y - slot.y) } : null;
    });
  });
  // Replay the slot pick of a deck attack: the revealed card covers the
  // first slot, the attack starts, and the first roll is made.
  const ids = await feed(dax, (game) => {
    const store = window.fourSouls.store;
    const s = store.getState();
    const you = s.lobby.table?.you ?? 0;
    const [first, second] = game.view.monsters ?? [];
    if (!first?.top || !second?.top) {
      throw new Error('no game');
    }
    const top = { ...second.top, id: 990 };
    first.top = top;
    game.events = [
      { kind: 'card_revealed', player: -1, object: top.id, card: top.card },
      { kind: 'attack_target', player: you, object: top.id, card: top.card },
      { kind: 'dice_rolled', player: you, amount: 4, label: { key: 'event.attack_roll' } },
    ];
    return { top: top.id };
  });
  // Let the dice settle for the picture.
  await shotWhen(dax.getByTestId('effect-dice'), 'deck-attack-roll', 300);
  await untilIdle([dax]);
  // The card flew to the slot and lay there as the one die was thrown.
  const placed = await dice();
  expect(placed).toHaveLength(1);
  expect(placed[0]).toHaveLength(1);
  expect(placed[0]?.[0]?.x).toBeLessThan(2);
  expect(placed[0]?.[0]?.y).toBeLessThan(2);
  // Then the board shows the card in its slot, and the copy is gone.
  await expect(dax.locator(`[data-zone="obj-${String(ids.top)}"]`)).toBeVisible();
  await expect(dax.getByTestId('placed')).toHaveCount(0);
});

// Dogma: "put a card named The Harbingers from outside the game into a
// monster slot". No deck gives it (R-ZONE-15): it fades in in the middle
// and out again, then lies in its new slot (Indomitable, R-ABIL-23).
// Friendly Ball: "Put a monster from under this in a monster slot": that
// one grows out of the ball.
test('a card from outside the game comes from no deck (37.26)', async ({ browser }) => {
  const [dot] = await startGame(browser, ['Dot', 'Ike'], { animations: true });
  if (!dot) {
    throw new Error('no pages');
  }
  // bring plays the arrival of a monster in a new slot, as the engine
  // sends it, and gives the card's centre in the first frames, from the
  // window's middle. ball: it comes from under the viewer's character.
  const bring = (id: number, ball: boolean) =>
    feed(
      dot,
      async (game, { id, ball }, send) => {
        const s = window.fourSouls.atTable();
        const rows = game.view.monsters ?? [];
        const top = rows[0]?.top;
        const me = game.view.players.find((p) => p.id === s.lobby.table.you)?.character;
        if (!top || !me) {
          throw new Error('no game');
        }
        game.view.monsters = [...rows, { top: { ...top, id } }];
        game.events = [
          { kind: 'expanded', player: -1, amount: 1, text: 'monster' },
          { kind: 'card_revealed', player: -1, object: id, card: top.card, text: 'outside the game', ...(ball ? { source: me.id } : {}) },
        ];
        const centre = (el: Element) => {
          const b = el.getBoundingClientRect();
          return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        };
        const from = centre(document.querySelector(`[data-zone="obj-${String(me.id)}"]`) ?? document.body);
        const seen: { x: number; y: number; opacity: number }[] = [];
        send();
        await new Promise<void>((done) => {
          const frame = () => {
            const box = document.querySelector('[data-testid="effect-reveal"] .effect-center');
            if (box) {
              const at = centre(box);
              seen.push({ x: at.x - window.innerWidth / 2, y: at.y - window.innerHeight / 2, opacity: Number(getComputedStyle(box).opacity) });
            }
            if (document.querySelector(`[data-zone="obj-${String(id)}"]`)) {
              done();
            } else {
              requestAnimationFrame(frame);
            }
          };
          requestAnimationFrame(frame);
        });
        return { seen, from: { x: from.x - window.innerWidth / 2, y: from.y - window.innerHeight / 2 } };
      },
      { id, ball },
    );
  const alone = (await bring(1990, false)).seen;
  expect(alone.length).toBeGreaterThan(5);
  // It never leaves the middle, and fades in and out there.
  expect(Math.max(...alone.map((p) => Math.hypot(p.x, p.y)))).toBeLessThan(3);
  expect(alone[0]?.opacity).toBeLessThan(0.5);
  expect(Math.max(...alone.map((p) => p.opacity))).toBeGreaterThan(0.95);
  expect(alone.at(-1)?.opacity).toBeLessThan(0.5);

  const { seen: caught, from } = await bring(1991, true);
  const start = caught[0] ?? { x: 0, y: 0, opacity: 0 };
  // Its first frame is near the ball, not in the middle.
  expect(Math.hypot(start.x - from.x, start.y - from.y)).toBeLessThan(Math.hypot(start.x, start.y));
  expect(start.opacity).toBe(1);
});

test('a deck attack shows the revealed monster large once (19.4)', async ({ browser }) => {
  const [vix] = await startGame(browser, ['Vix', 'Wen'], { animations: true });
  if (!vix) {
    throw new Error('no pages');
  }
  // Replay a deck attack: the top card is revealed, then it covers the
  // first slot and the first roll is made.
  const effects = await recordEffects(vix);
  await feed(vix, (game, _, send) => {
    const { you } = window.fourSouls.atTable().lobby.table;
    const [first, second] = game.view.monsters ?? [];
    const card = second?.top?.card;
    if (!first || !second?.top || !card) {
      throw new Error('no game');
    }
    // The engine's view shows the drawn card while its slot is picked
    // (19.9); the slot's card is a new object (19.191).
    game.view.revealed = { ...second.top, id: 989 };
    game.events = [{ kind: 'card_revealed', player: you, object: 989, card }];
    send();
    delete game.view.revealed;
    first.top = { ...second.top, id: 990 };
    game.events = [
      { kind: 'card_revealed', player: -1, object: 990, card },
      { kind: 'attack_target', player: you, object: 990, card },
      { kind: 'dice_rolled', player: you, amount: 4, label: { key: 'event.attack_roll' } },
    ];
    send();
  });
  // Let the dice settle for the picture.
  await shotWhen(vix.getByTestId('effect-dice'), 'deck-attack-once', 300);
  await untilIdle([vix]);
  await expect(vix.locator('[data-zone="obj-990"]')).toBeVisible();
  // The drawn card shows large; in its slot it only flies there.
  expect(await kinds(effects)).toEqual(['reveal', 'place', 'dice']);
});

test('a deck attack monster does not pop in after it lands (19.6)', async ({ browser }) => {
  const [yara] = await startGame(browser, ['Yara', 'Bram'], { animations: true });
  if (!yara) {
    throw new Error('no pages');
  }
  // How see-through the card is as the board draws it in its slot.
  const landed = await recordEach(yara, '[data-zone="obj-990"]', opacityOf);
  // Replay the slot pick of a deck attack, as above.
  await feed(yara, (game) => {
    const s = window.fourSouls.store.getState();
    const you = s.lobby.table?.you ?? 0;
    const [first, second] = game.view.monsters ?? [];
    if (!first || !second?.top) {
      throw new Error('no game');
    }
    first.top = { ...second.top, id: 990 };
    game.events = [
      { kind: 'card_revealed', player: -1, object: 990, card: second.top.card },
      { kind: 'attack_target', player: you, object: 990, card: second.top.card },
      { kind: 'dice_rolled', player: you, amount: 4, label: { key: 'event.attack_roll' } },
    ];
  });
  const card = yara.locator('[data-zone="obj-990"]');
  await expect(card).toBeVisible();
  // A pop would be half way now.
  await shot(yara, 'deck-attack-landed', 60);
  // The card that flew there is already whole: no second arrival.
  expect(await landed()).toEqual([1]);
});

test('a deck attack keeps the drawn monster in view while its slot is picked (19.9)', async ({ browser }) => {
  const [odo] = await startGame(browser, ['Odo', 'Kye'], { animations: true });
  if (!odo) {
    throw new Error('no pages');
  }
  // Each card shown large or flying to a slot, and if the deck shows the
  // drawn card then.
  const flown = await recordEach(odo, '[data-testid="effect-reveal"] .effect-center, [data-testid="effect-place"] .effect-fly', (el) => [
    el.parentElement?.getAttribute('data-testid'),
    document.querySelector('[data-zone="obj-989"]') !== null,
  ]);
  // Replay the draw of a deck attack: the top card is revealed and the
  // attacker is asked for a slot to put it in.
  const { name, slots } = await feed(odo, (game) => {
    const store = window.fourSouls.store;
    const s = store.getState();
    const you = s.lobby.table?.you ?? 0;
    const slots = game.view.monsters ?? [];
    const card = slots[1]?.top?.card;
    if (!card || slots.some((m) => !m.top)) {
      throw new Error('no game');
    }
    game.view.revealed = { id: 989, card, charged: false };
    game.view.waiting = { kind: 4, player: you, purpose: 2, options: slots.map((m, i) => ({ key: 'ask.slot_card', args: { n: i + 1, card: { card: m.top?.card ?? '' } } })) };
    game.view.options = slots.map((m) => ({ object: m.top?.id ?? 0, player: -1 }));
    game.allowed = slots.map((_, i) => ({ player: you, kind: 4, choice: i }));
    game.events = [{ kind: 'card_revealed', player: you, object: 989, card }];
    return { name: s.cards.get(card)?.name ?? card, slots: slots.length };
  });
  // After the large reveal, the card stays face up on the monster deck
  // until the slot is picked. The slot is picked on the table, with no
  // dialog (18.11): the slots glow and the banner says what to do.
  const title = odo.locator('.prompt-title');
  await untilIdle([odo]);
  expect(await flown()).toEqual([['effect-reveal', false]]);
  await expect(title).toHaveText(tr('choice.title.monster_slot'));
  // The deck card pops in.
  await shot(odo, 'deck-attack-pick-slot', 400);
  const drawn = odo.locator('[data-zone="deck-monster"] [data-zone="obj-989"]');
  await expect(drawn).toBeVisible();
  await expect(drawn).toHaveAccessibleName(name);
  await expect(odo.locator('.choice')).toHaveCount(0);
  await expect(odo.locator('.prompt-hint')).toHaveText(tr('banner.pick_table'));
  await expect(odo.locator('.board-monsters .card.hl-pick')).toHaveCount(slots);
  // Once it flies into its slot, the deck no longer shows it.
  await feed(odo, (game) => {
    const s = window.fourSouls.store.getState();
    const [first] = game.view.monsters ?? [];
    const drawn = game.view.revealed;
    if (!first || !drawn) {
      throw new Error('no game');
    }
    first.top = { ...drawn, id: 990 };
    delete game.view.revealed;
    game.view.waiting = { kind: 1, player: s.lobby.table?.you ?? 0 };
    game.allowed = [];
    game.events = [{ kind: 'card_revealed', player: -1, object: 990, card: drawn.card }];
  });
  await untilIdle([odo]);
  expect((await flown()).slice(1)).toEqual([['effect-place', false]]);
  await expect(odo.locator('[data-zone="obj-989"]')).toHaveCount(0);
  await expect(odo.locator('[data-zone="obj-990"]')).toBeVisible();
  await expect(title).not.toHaveText(tr('choice.title.monster_slot'));
});

// centre is where an element's middle is, once its box holds still: the
// coin, for one, is drawn anew when its image fails to load.
async function centre(page: Page, selector: string): Promise<{ x: number; y: number }> {
  let last = '';
  let box: { x: number; y: number; width: number; height: number } | null = null;
  await expect
    .poll(
      async () => {
        box = await page.locator(selector).boundingBox();
        const now = JSON.stringify(box);
        const still = box !== null && now === last;
        last = now;
        return still;
      },
      { intervals: [100] },
    )
    .toBe(true);
  const b = box as { x: number; y: number; width: number; height: number } | null;
  if (!b) {
    throw new Error(`no ${selector}`);
  }
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

test('a refilled slot\'s card grows out of its deck, then flies from the middle (15.73)', async ({ browser }) => {
  const [lia] = await startGame(browser, ['Lia', 'Otto'], { animations: true });
  if (!lia) {
    throw new Error('no pages');
  }
  const deck = await centre(lia, '[data-zone="deck-monster"]');
  const reveals = await recordEach(lia, '[data-testid="effect-reveal"] .card', spot);
  const places = await recordEach(lia, '[data-testid="effect-place"] .effect-fly', spot);
  // Replay a slot refill: a new monster is revealed into the first slot.
  await feed(lia, (game) => {
    const [first, second] = game.view.monsters ?? [];
    if (!first || !second?.top) {
      throw new Error('no game');
    }
    first.top = { ...second.top, id: 990 };
    game.events = [{ kind: 'card_revealed', player: -1, object: 990, card: second.top.card }];
  });
  await shotWhen(lia.getByTestId('effect-reveal'), 'reveal-from-deck');
  await shot(lia, 'reveal-held', 700);
  await shotWhen(lia.getByTestId('effect-place'), 'reveal-to-slot');
  await untilIdle([lia]);
  await expect(lia.locator('[data-zone="obj-990"]')).toBeVisible();
  // The reveal starts small on the deck; the flight starts large in
  // the middle of the window.
  const [start, ...again] = await reveals();
  const [flight, ...more] = await places();
  if (!start || !flight) {
    throw new Error('no reveal or no flight');
  }
  expect([...again, ...more]).toEqual([]); // each once
  expect(Math.abs(start.x - deck.x)).toBeLessThan(30);
  expect(Math.abs(start.y - deck.y)).toBeLessThan(30);
  expect(start.w).toBeLessThan(160);
  expect(Math.abs(flight.x - 640)).toBeLessThan(30);
  expect(Math.abs(flight.y - 360)).toBeLessThan(30);
  expect(flight.w).toBeGreaterThan(200);
});

test('a killed monster\'s covered card shows in its slot, not from the deck (19.72)', async ({ browser }) => {
  const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
  if (!ari) {
    throw new Error('no pages');
  }
  // Replay a covering monster's death: the card below it is uncovered
  // (prev: its covered object) and is the slot's new top.
  const effects = await recordEffects(ari);
  const skulls = await recordEach(ari, '[data-testid="skull"]', spot);
  await feed(ari, (game) => {
    const [first, second] = game.view.monsters ?? [];
    const old = first?.top;
    if (!first || !old || !second?.top) {
      throw new Error('no game');
    }
    first.top = { ...second.top, id: 990 };
    game.events = [
      { kind: 'died', player: -1, object: 999, card: old.card, prev: old.id },
      { kind: 'card_revealed', player: -1, object: 990, prev: 989, card: second.top.card },
    ];
  });
  const card = ari.locator('[data-zone="obj-990"]');
  await expect(card).toBeVisible();
  // It pops in place.
  await shot(ari, 'uncover-in-place', 150);
  await ended(ari);
  expect(await kinds(effects)).toEqual(['deaths']);
  expect(await skulls()).toHaveLength(1);
});

// flying is a card on its way from one place to another.
const flying = '[data-testid="effect-fly"] .effect-fly';

// near tells if two points are within 30 px.
function near(a: { x: number; y: number } | undefined, b: { x: number; y: number }): boolean {
  return !!a && Math.abs(a.x - b.x) < 30 && Math.abs(a.y - b.y) < 30;
}

test('a dead monster flies from its slot to the monster discard (19.73)', async ({ browser }) => {
  const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
  if (!ari) {
    throw new Error('no pages');
  }
  const slot = await centre(ari, '[data-zone="monster-slot-0"]');
  const discard = await centre(ari, '[data-zone="discard-monster"]');
  await trackBoxes(ari, { fly: flying });
  const effects = await recordEffects(ari);
  const skulls = await recordEach(ari, '[data-testid="skull"]', spot);
  // Replay a monster's death with no soul: it dies in the first slot
  // (held object 999) and goes to the monster discard (prev: 999).
  await feed(ari, (game) => {
    const first = game.view.monsters?.[0];
    const old = first?.top;
    if (!first || !old) {
      throw new Error('no game');
    }
    delete first.top;
    game.view.discards[2] = { ...old, id: 998 };
    game.events = [
      { kind: 'died', player: -1, object: 999, card: old.card, prev: old.id },
      { kind: 'discarded', player: -1, object: 998, card: old.card, prev: 999 },
    ];
  });
  await shotWhen(ari.getByTestId('skull'), 'death-skull');
  await ended(ari);
  // The skull first, then the card flies from its slot to the discard.
  expect(await kinds(effects)).toEqual(['deaths', 'fly']);
  expect((await skulls()).map((s) => near(s, slot))).toEqual([true]);
  await shot(ari, 'death-in-discard');
  const { fly } = await tracked(ari);
  expect(near(fly?.[0], slot)).toBe(true);
  expect(near(fly?.at(-1), discard)).toBe(true);
});

// R-ABIL-20: "when it enters play the active player picks a player who
// gains it"; Curse of the Soulless may pass one on.
test('a curse flies from its slot to its player, then to the next one (37.22)', async ({ browser }) => {
  const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
  if (!ari) {
    throw new Error('no pages');
  }
  const slot = await centre(ari, '[data-zone="monster-slot-0"]');
  const seats = await ari.evaluate(() => {
    const you = window.fourSouls.atTable().lobby.table.you;
    return { you, other: you === 0 ? 1 : 0 };
  });
  const bottom = await centre(ari, `[data-zone="player-${String(seats.you)}"]`);
  const top = await centre(ari, `[data-zone="player-${String(seats.other)}"]`);
  // gain gives the curse to player to: out of the first slot, or from
  // the player from.
  const gain = (to: number, id: number, from?: number) =>
    feed(ari, (game, [to, id, from], send) => {
      const first = game.view.monsters?.[0];
      if (!first?.top && from === undefined) {
        throw new Error('no monster');
      }
      const curse = { id, card: 'curse_of_loss', role: 6, charged: false };
      if (first && from === undefined) {
        // The table before: the curse waits in the slot for its player.
        first.top = { id: 1930, card: curse.card, role: 6, charged: false };
        send();
        delete first.top;
      }
      for (const p of game.view.players) {
        p.in_play = (p.in_play ?? []).filter((c) => c.id !== id);
        if (p.id === to) {
          p.in_play.push(curse);
        }
      }
      game.events = [{ kind: 'cursed', player: to, object: id, card: curse.card, ...(from === undefined ? {} : { by: from + 1 }) }];
      send();
    }, [to, id, from] as const);
  // How see-through the curse is as it lands at a player.
  const landed = (seat: number) => recordEach(ari, `[data-zone="player-${String(seat)}"] [data-zone="obj-1931"]`, opacityOf);
  // Each flying card, and if the slot still shows the curse then.
  const flights = await recordEach(ari, flying, () => document.querySelector('[data-zone="obj-1930"]')?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ?? false);

  await trackBoxes(ari, { fly: flying });
  const effects = await recordEffects(ari);
  const mine = await landed(seats.you);
  await gain(seats.you, 1931);
  await shotWhen(ari.getByTestId('effect-fly'), 'curse-flies', 150);
  await untilIdle([ari]);
  // The slot shows empty while the curse flies.
  expect(await flights()).toEqual([false]);
  await expect(ari.locator('[data-zone="obj-1930"]')).toHaveCount(0);
  await expect.poll(mine).toEqual([1]); // it flew in: no second arrival (19.6)
  expect(await kinds(effects)).toEqual(['fly']);
  const { fly } = await tracked(ari);
  expect(near(fly?.[0], slot)).toBe(true);
  expect(near(fly?.at(-1), bottom)).toBe(true);

  const held = await centre(ari, '[data-zone="obj-1931"]');
  await trackBoxes(ari, { fly: flying });
  const theirs = await landed(seats.other);
  await gain(seats.other, 1931, seats.you);
  await untilIdle([ari]);
  await expect.poll(theirs).toEqual([1]);
  expect(await kinds(effects)).toEqual(['fly', 'fly']);
  const passed = (await tracked(ari)).fly;
  expect(near(passed?.[0], held)).toBe(true);
  expect(near(passed?.at(-1), top)).toBe(true);
});

test('a dead soul monster flies from its slot to its player after a reward roll (19.73)', async ({ browser }) => {
  const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
  if (!ari) {
    throw new Error('no pages');
  }
  const slot = await centre(ari, '[data-zone="monster-slot-0"]');
  const seat = await ari.evaluate(() => window.fourSouls.store.getState().game?.view.players[0]?.id ?? 0);
  const player = await centre(ari, `[data-zone="player-${String(seat)}"]`);
  await trackBoxes(ari, { fly: flying });
  const effects = await recordEffects(ari);
  const skulls = await recordEach(ari, '[data-testid="skull"]', spot);
  // Replay a death (held object 999), a reward roll, then the soul the
  // player gains from it (prev: 999), each in its own update.
  await feed(
    ari,
    (game, p, send) => {
      const first = game.view.monsters?.[0];
      const old = first?.top;
      if (!first || !old) {
        throw new Error('no game');
      }
      delete first.top;
      game.events = [{ kind: 'died', player: -1, object: 999, card: old.card, prev: old.id }];
      send();
      game.events = [{ kind: 'dice_rolled', player: p, amount: 4, label: { key: 'event.reward_roll' } }];
      send();
      game.events = [{ kind: 'gained_soul', player: p, object: 997, card: old.card, prev: 999 }];
      send();
    },
    seat,
  );
  await ended(ari);
  expect(await kinds(effects)).toEqual(['deaths', 'dice', 'fly']);
  expect((await skulls()).map((s) => near(s, slot))).toEqual([true]);
  const { fly } = await tracked(ari);
  expect(near(fly?.[0], slot)).toBe(true);
  expect(near(fly?.at(-1), player)).toBe(true);
});

test('a revealed card that stays in its deck shrinks back onto it (15.73)', async ({ browser }) => {
  const [noa] = await startGame(browser, ['Noa', 'Pim'], { animations: true });
  if (!noa) {
    throw new Error('no pages');
  }
  const deck = await centre(noa, '[data-zone="deck-monster"]');
  await trackBoxes(noa, { reveal: '[data-testid="effect-reveal"] .card' });
  // Replay a reveal of the deck's top card that leaves it there.
  await feed(noa, (game) => {
    const card = game.view.monsters?.[1]?.top?.card;
    if (!card) {
      throw new Error('no game');
    }
    game.events = [{ kind: 'card_revealed', player: -1, object: 991, card, text: 'monster deck' }];
  });
  await shotWhen(noa.getByTestId('effect-reveal'), 'reveal-back-to-deck', 1250);
  await ended(noa);
  const { reveal } = await tracked(noa);
  const end = reveal?.at(-1);
  if (!end) {
    throw new Error('no boxes');
  }
  expect(Math.abs(end.x - deck.x)).toBeLessThan(30);
  expect(Math.abs(end.y - deck.y)).toBeLessThan(30);
  expect(end.w).toBeLessThan(160);
});

// trackBoxes records, every frame, the box of the first element each
// selector finds, in window.tracked (15.74), for where a motion ends;
// where it starts is for recordEach too. It stops when the boxes are
// read, or after 10 s, so a loop left running never slows the test.
// An element's first box is taken when it joins the page, before the
// test can pause or jump its animation (19.37).
async function trackBoxes(page: Page, selectors: Record<string, string>): Promise<void> {
  await page.evaluate((sel) => {
    const w = window as unknown as { tracked: Record<string, { x: number; y: number; w: number; hidden: boolean }[]>; tracking: boolean };
    w.tracked = Object.fromEntries(Object.keys(sel).map((k) => [k, []]));
    w.tracking = true;
    const end = performance.now() + 10_000;
    const sample = (firstOnly: boolean) => {
      for (const [k, s] of Object.entries(sel)) {
        const list = w.tracked[k];
        const el = document.querySelector(s);
        if (el && list && (!firstOnly || list.length === 0)) {
          const r = el.getBoundingClientRect();
          const hidden = getComputedStyle(el).visibility === 'hidden';
          list.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, hidden });
        }
      }
    };
    const added = new MutationObserver(() => {
      sample(true);
    });
    added.observe(document.body, { childList: true, subtree: true });
    const frame = () => {
      sample(false);
      if (w.tracking && performance.now() < end) {
        requestAnimationFrame(frame);
      } else {
        added.disconnect();
      }
    };
    requestAnimationFrame(frame);
  }, selectors);
}

function tracked(page: Page): Promise<Record<string, { x: number; y: number; w: number; hidden: boolean }[]>> {
  return page.evaluate(() => {
    const w = window as unknown as { tracked: Record<string, { x: number; y: number; w: number; hidden: boolean }[]>; tracking: boolean };
    w.tracking = false;
    return w.tracked;
  });
}

// putLoot shows a loot card of the viewer's hand on the stack as
// object 700, played by the viewer (mine) or the other player. With
// played, the update says it was just played. With cents, a second
// update follows at once.
async function putLoot(page: Page, mine: boolean, played: boolean, cents = false): Promise<void> {
  await feed(
    page,
    (game, { mine, played, cents }, send) => {
      const { you } = window.fourSouls.atTable().lobby.table;
      const other = game.view.players.find((p) => p.id !== you)?.id ?? 1;
      const card = game.view.players.find((p) => p.id === you)?.hand?.[0]?.card;
      if (!card) {
        throw new Error('no game');
      }
      const controller = mine ? you : other;
      const none = { card: '', index: 0 };
      game.view.stack = [{ id: 50, kind: 0, controller, source: 700, card, target: { player: -1 }, ability: none, roll_for: none }];
      game.events = played ? [{ kind: 'loot_played', player: controller, object: 700, card }] : [];
      send();
      // cents: the next update comes at once; the controller gains 1¢ (20.9).
      if (cents) {
        game.events = [{ kind: 'gained_cents', player: controller, amount: 1 }];
        send();
      }
    },
    { mine, played, cents },
  );
}

test("another player's loot card rises from their hand and shrinks into the stack (15.74)", async ({ browser }) => {
  const [ula] = await startGame(browser, ['Ula', 'Vic'], { animations: true });
  if (!ula) {
    throw new Error('no pages');
  }
  const other = await ula.evaluate(() => {
    const s = window.fourSouls.store.getState();
    return s.lobby.table?.you === 0 ? 1 : 0;
  });
  const hand = await centre(ula, `[data-zone="hand-${String(other)}"]`);
  const stack = await centre(ula, '[data-zone="stack"]');
  // Slow, so on a loaded machine too the last frame seen is close to the
  // end of the short motion (19.318).
  await ula.evaluate(() => window.fourSouls.store.getState().patchSettings({ animation: 'slow' }));
  await trackBoxes(ula, { pop: '[data-testid="played-pop"] .card' });
  await putLoot(ula, false, true);
  await shotWhen(ula.getByTestId('played-pop'), 'played-from-hand');
  await shot(ula, 'played-to-stack', 1250);
  await untilIdle([ula]);
  await expect(ula.locator('[data-zone="played-700"]')).toBeVisible();
  await shot(ula, 'played-under-stack');
  // It stays large a while after the view is drawn, then leaves (20.9).
  await expect(ula.getByTestId('played-pop')).toHaveCount(0);
  const { pop } = await tracked(ula);
  const first = pop?.[0];
  const last = pop?.at(-1);
  if (!first || !last) {
    throw new Error('no boxes');
  }
  expect(Math.abs(first.x - hand.x)).toBeLessThan(40);
  expect(Math.abs(first.y - hand.y)).toBeLessThan(40);
  expect(first.w).toBeLessThan(120);
  expect(Math.abs(last.x - stack.x)).toBeLessThan(40);
  expect(Math.abs(last.y - stack.y)).toBeLessThan(40);
  expect(last.w).toBeLessThan(140);
});

for (const mine of [false, true]) {
  const whose = mine ? 'the viewer\'s own play shows no big card' : "another player's play shows big while the game goes on";
  test(`${whose} (20.9)`, async ({ browser }) => {
    const [cid] = await startGame(browser, ['Cid', 'Dot'], { animations: true });
    if (!cid) {
      throw new Error('no pages');
    }
    // The big card and each popup, in order, if the big card shows then,
    // and when, in ms of the page's clock.
    const shown = await recordEach(cid, '[data-testid="played-pop"], .effect-popup', (el) => ({
      what: el.getAttribute('data-testid') ?? el.textContent,
      big: document.querySelector('[data-testid="played-pop"]') !== null,
      at: performance.now(),
    }));
    // When the store got the big card: its wait starts in the same task.
    const big = await record(cid, () => {
      const w = window as unknown as { bigAt?: number };
      return window.fourSouls.store.getState().big ? (w.bigAt ??= performance.now()) : undefined;
    });
    // The play, and at once the next update: its controller gains 1¢.
    await putLoot(cid, mine, true, true);
    if (!mine) {
      await shotWhen(cid.getByTestId('effect-popup'), 'played-stays');
    }
    await untilIdle([cid]);
    await expect(cid.locator('[data-zone="stack-src-700"]')).toBeVisible();
    const seen = await shown();
    if (mine) {
      expect(seen.map((s) => [s.what, s.big])).toEqual([['+1¢', false]]);
      return;
    }
    // The popup waits the big card's wait, and plays under it.
    expect(seen.map((s) => [s.what, s.big])).toEqual([
      ['played-pop', true],
      ['+1¢', true],
    ]);
    const [start = NaN] = await big();
    // A timer may round a millisecond down.
    expect((seen[1]?.at ?? 0) - start).toBeGreaterThan(feel.played.wait * 1000 - 2);
    await expect(cid.getByTestId('played-pop')).toHaveCount(0);
  });
}

for (const mine of [false, true]) {
  const from = mine ? 'its stack row' : 'the large card under the stack';
  test(`a resolved loot card flies to the discard from ${from} (15.74)`, async ({ browser }) => {
    const [wes] = await startGame(browser, ['Wes', 'Xia'], { animations: true });
    if (!wes) {
      throw new Error('no pages');
    }
    await putLoot(wes, mine, false);
    const at = mine ? '[data-zone="stack-src-700"]' : '[data-zone="played-700"] .card';
    await expect(wes.locator(at)).toBeVisible();
    const start = await centre(wes, at);
    // The flying card and the popup after it, in order, with their place.
    const played = await recordEach(wes, `${flying} .card, .effect-popup`, (el) => {
      const r = el.getBoundingClientRect();
      return { text: el.matches('.effect-popup') ? el.textContent : 'card', x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    // looks is how the card shows at one of its places, each change.
    const looks = (zone: string) =>
      record(
        wes,
        (zone) => {
          const el = document.querySelector(`[data-zone="${zone}"]`);
          return el ? getComputedStyle(el).visibility : 'gone';
        },
        zone,
      );
    const row = await looks('stack-src-700');
    const large = await looks('played-700');
    // The loot resolves: it leaves the stack for the loot discard, then
    // its effect plays (19.41).
    await feed(wes, (game) => {
      const item = game.view.stack?.[0];
      if (!item) {
        throw new Error('no game');
      }
      game.view.stack = [];
      game.events = [
        { kind: 'discarded', player: item.controller, object: 900, prev: 700, card: item.card, text: 'stack' },
        { kind: 'gained_cents', player: item.controller, amount: 1 },
      ];
    });
    await shotWhen(wes.getByTestId('effect-fly'), mine ? 'discard-from-stack-row' : 'discard-from-played');
    await shotWhen(wes.getByText('+1¢'), mine ? 'discard-then-popup-row' : 'discard-then-popup-played');
    await untilIdle([wes]);
    await expect(wes.locator('[data-zone="stack-src-700"]')).toHaveCount(0);
    const seen = await played();
    expect(seen.map((s) => s.text)).toEqual(['card', '+1¢']);
    expect(Math.abs((seen[0]?.x ?? 0) - start.x)).toBeLessThan(30);
    expect(Math.abs((seen[0]?.y ?? 0) - start.y)).toBeLessThan(30);
    // The card hides while its copy flies, so it is seen once, and never
    // shows on the stack again (19.41). Only another player's play is
    // also large under the stack.
    expect(await row()).toEqual(['visible', 'hidden', 'gone']);
    expect(await large()).toEqual(mine ? ['gone'] : ['visible', 'hidden', 'gone']);
  });
}

test('stolen cents fly as a coin from the victim to the thief (15.75)', async ({ browser }) => {
  const [yan] = await startGame(browser, ['Yan', 'Zed'], { animations: true });
  if (!yan) {
    throw new Error('no pages');
  }
  const ids = await yan.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const you = s.lobby.table?.you ?? 0;
    return { you, other: you === 0 ? 1 : 0 };
  });
  const thief = await centre(yan, `[data-zone="player-${String(ids.you)}"] .coin`);
  const victim = await centre(yan, `[data-zone="player-${String(ids.other)}"] .coin`);
  await trackBoxes(yan, { coin: '[data-testid="cents-coin"]' });
  const texts = await recordEach(yan, '.effect-popup', textOf);
  const coins = await recordEach(yan, '[data-testid="cents-coin"]', spot);
  // The viewer steals 2¢ from the other player.
  await feed(yan, (game, ids) => {
    game.events = [{ kind: 'stole', player: ids.you, amount: 2, text: String(ids.other) }];
  }, ids);
  await shotWhen(yan.locator('.effects .effect-popup'), 'steal-coin', 150);
  await shotWhen(yan.getByText(tr('effect.stolen', { n: 2 })), 'steal-landed');
  await ended(yan);
  // The loss, the gain, and one coin for the whole theft.
  expect(await texts()).toEqual(['−2¢', tr('effect.stolen', { n: 2 })]);
  expect(await coins()).toHaveLength(1);
  const { coin } = await tracked(yan);
  const first = coin?.[0];
  const last = coin?.at(-1);
  if (!first || !last) {
    throw new Error('no boxes');
  }
  expect(Math.abs(first.x - victim.x)).toBeLessThan(30);
  expect(Math.abs(first.y - victim.y)).toBeLessThan(30);
  expect(Math.abs(last.x - thief.x)).toBeLessThan(30);
  expect(Math.abs(last.y - thief.y)).toBeLessThan(30);
});

// R-MECH-42: "Lose ¢: … if you have fewer, lose all you have". Go sends
// what was really lost, so a player with no ¢ shows no loss.
test('lost cents pop up in red on the player who lost them (37.22)', async ({ browser }) => {
  const [yan] = await startGame(browser, ['Yan', 'Zed'], { animations: true });
  if (!yan) {
    throw new Error('no pages');
  }
  const popups = await recordEach(yan, '.effects .effect-popup', (el) => ({
    text: el.textContent,
    bad: el.matches('.effect-bad'),
    x: Number.parseFloat((el as HTMLElement).style.left),
    y: Number.parseFloat((el as HTMLElement).style.top),
  }));
  const other = await feed(yan, (game) => {
    const s = window.fourSouls.inGame();
    const other = s.lobby.table?.you === 0 ? 1 : 0;
    game.events = [
      { kind: 'lost_cents', player: s.lobby.table?.you ?? 0, amount: 0 },
      { kind: 'lost_cents', player: other, amount: 3 },
    ];
    return other;
  });
  await shotWhen(yan.locator('.effects .effect-popup'), 'lost-cents', 250);
  await ended(yan);
  const lost = await popups();
  expect(lost.map((p) => [p.text, p.bad])).toEqual([['−3¢', true]]);
  // It rises from the middle of the player who lost them (zoneCenter).
  const at = lost[0] ?? { x: NaN, y: NaN };
  const panel = await centre(yan, `[data-zone="player-${String(other)}"]`);
  expect(Math.abs(at.x - panel.x)).toBeLessThan(2);
  expect(Math.abs(at.y - panel.y)).toBeLessThan(2);
});

test('a changed roll turns from its old value, hit by the card that changed it (15.76)', async ({ browser }) => {
  const [abe] = await startGame(browser, ['Abe', 'Bea'], { animations: true });
  if (!abe) {
    throw new Error('no pages');
  }
  // A roll of 3 by the viewer is on the stack.
  const ids = await feed(abe, (game) => {
    const s = window.fourSouls.atTable();
    const you = s.lobby.table?.you ?? 0;
    const character = game.view.players.find((p) => p.id === you)?.character.id;
    if (character === undefined) {
      throw new Error('no game');
    }
    const none = { card: '', index: 0 };
    game.view.stack = [{ id: 60, kind: 3, controller: you, source: 0, roll: 3, target: { player: you }, ability: none, roll_for: none }];
    return { you, character };
  });
  const from = await centre(abe, `[data-zone="obj-${String(ids.character)}"]`);
  await trackBoxes(abe, { shot: '[data-testid="roll-shot"]', die: '[data-testid="changed-die"]' });
  // What the die shows, with its words, and if the shot is on its way.
  const looks = await record(abe, () => {
    const die = document.querySelector('[data-testid="changed-die"]');
    return die ? { face: die.getAttribute('data-face'), words: die.parentElement?.querySelector('.effect-label')?.textContent ?? '' } : undefined;
  });
  const shots = await recordEach(abe, '[data-testid="roll-shot"]', () => document.querySelector('[data-testid="changed-die"]')?.getAttribute('data-face') ?? '');
  // The viewer's character changes it to 5.
  await feed(abe, (game, ids) => {
    game.events = [{ kind: 'roll_changed', player: ids.you, amount: 5, stack_id: 60, source: ids.character }];
  }, ids);
  await shotWhen(abe.locator('.effects'), 'roll-change-start');
  await shotWhen(abe.getByTestId('roll-shot'), 'roll-change-shot');
  await shotWhen(abe.locator('[data-testid="changed-die"][data-face="5"]'), 'roll-change-turned');
  await ended(abe);
  // One die: the old value, the shot, then the new value.
  const words = tr('effect.roll_changed', { player: 'Abe', old: 3, n: 5 });
  expect(await looks()).toEqual([
    { face: '3', words },
    { face: '5', words },
  ]);
  expect(await shots()).toEqual(['3']);
  // The shot starts on the character and ends on the die.
  const boxes = await tracked(abe);
  const first = boxes.shot?.[0];
  const last = boxes.shot?.at(-1);
  const at = boxes.die?.at(-1);
  if (!first || !last || !at) {
    throw new Error('no boxes');
  }
  expect(Math.abs(first.x - from.x)).toBeLessThan(30);
  expect(Math.abs(first.y - from.y)).toBeLessThan(30);
  expect(Math.abs(last.x - at.x)).toBeLessThan(40);
  expect(Math.abs(last.y - at.y)).toBeLessThan(40);
});

test('damage from a card no longer on screen flies from the player who dealt it (15.77)', async ({ browser }) => {
  const [cy] = await startGame(browser, ['Cy', 'Di'], { animations: true });
  if (!cy) {
    throw new Error('no pages');
  }
  const ids = await cy.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = s.game;
    const you = s.lobby.table?.you ?? 0;
    const character = game?.view.players.find((p) => p.id === you)?.character.id;
    const monster = game?.view.monsters?.find((m) => m.top)?.top?.id;
    if (character === undefined || monster === undefined) {
      throw new Error('no game');
    }
    return { you, character, monster };
  });
  const from = await centre(cy, `[data-zone="obj-${String(ids.character)}"]`);
  const shots = await recordEach(cy, '[data-testid="shot"]', spot);
  const bursts = await recordEach(cy, '[data-testid="burst"]', textOf);
  // A resolved Bomb (object 999, gone) deals 1 damage to a monster.
  await feed(cy, (game, ids) => {
    game.events = [{ kind: 'damaged', player: -1, object: ids.monster, amount: 1, source: 999, by: ids.you + 1 }];
  }, ids);
  // The picture shows the shot in flight, paused a third of the way.
  if (process.env.SCREENSHOTS) {
    await cy.getByTestId('shot').waitFor();
    const pause = (on: boolean) =>
      cy.evaluate((on) => {
        for (const a of document.getAnimations()) {
          if (on) {
            a.pause();
            a.currentTime = Math.max(Number(a.currentTime ?? 0), 150);
          } else {
            a.play();
          }
        }
      }, on);
    await pause(true);
    await shot(cy, 'damage-start');
    await pause(false);
  }
  await shotWhen(cy.getByTestId('burst'), 'damage-from-player', 200);
  await untilIdle([cy]);
  // One shot, from the character; the client before 15.77 sent none.
  const [first, ...more] = await shots();
  if (!first) {
    throw new Error('no shot');
  }
  expect(more).toEqual([]);
  expect(await bursts()).toEqual(['−1']);
  expect(Math.abs(first.x - from.x)).toBeLessThan(30);
  expect(Math.abs(first.y - from.y)).toBeLessThan(30);
});

test('each looted card makes its sound, from the deck or the discard (18.7)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  const drawn = await recordEach(ola, '[data-testid="drawn-card"]', (el) => el.getAttribute('data-own'));
  // Replay the view with two cards from the loot deck and one from the
  // loot discard.
  await feed(ola, (game) => {
    const s = window.fourSouls.store.getState();
    const you = s.lobby.table?.you ?? 0;
    game.events = [
      { kind: 'looted', player: you, object: 1001 },
      { kind: 'looted', player: you, object: 1002 },
      { kind: 'looted', player: you, object: 1003, text: 'from the discard' },
    ];
  });
  await ended(ola);
  expect(await drawn()).toEqual(['true', 'true', 'true']);
  // One deal per card, the one from the discard too; each lands with a
  // sound of its own, one of three (20.7).
  const deal = ['/cardimg/assets/sounds/loot-draw.mp3', '/cardimg/assets/sounds/loot-land.mp3'];
  expect((await playedSounds(ola)).map((p) => p.replace(/-\d\.mp3$/, '.mp3'))).toEqual([...deal, ...deal, ...deal]);
});

// Drawn is one drawn card as it leaves its pile (20.7): if it is the
// viewer's, how many are in the air then, and how many of its sides are
// a face.
interface Drawn {
  own: string;
  most: number;
  faces: number;
}

function recordDraws(page: Page): Promise<() => Promise<Drawn[]>> {
  return recordEach(page, '[data-testid="drawn-card"]', (el) => ({
    own: el.getAttribute('data-own') ?? '',
    most: document.querySelectorAll('[data-testid="drawn-card"]').length,
    faces: el.querySelectorAll('.effect-draw-face:not(.effect-draw-back)').length,
  }));
}

// trackWidths records, every frame, each drawn card's largest width
// (20.7). It stops when read, or after 15 s.
async function trackWidths(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { widths: number[]; trackingWidths: boolean };
    w.widths = [];
    w.trackingWidths = true;
    let last: Element | null = null;
    const end = performance.now() + 15_000;
    const frame = () => {
      const el = document.querySelector('[data-testid="drawn-card"]');
      if (el && el !== last) {
        w.widths.push(0);
      }
      last = el;
      if (el) {
        const i = w.widths.length - 1;
        w.widths[i] = Math.max(w.widths[i] ?? 0, el.getBoundingClientRect().width);
      }
      if (w.trackingWidths && performance.now() < end) {
        requestAnimationFrame(frame);
      }
    };
    requestAnimationFrame(frame);
  });
}

function widths(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const w = window as unknown as { widths: number[]; trackingWidths: boolean };
    w.trackingWidths = false;
    return w.widths;
  });
}

// loot replays the view with cards looted by player, each also put in
// the viewer's hand when they are the viewer's own (20.7).
async function loot(page: Page, other: boolean, cards: string[], discard = false): Promise<void> {
  await feed(
    page,
    (game, { other, cards, discard }) => {
      const s = window.fourSouls.store.getState();
      const you = s.lobby.table?.you ?? 0;
      const who = game.view.players.find((p) => (other ? p.id !== you : p.id === you));
      if (!who) {
        throw new Error('no game');
      }
      who.hand_size += cards.length;
      const events = cards.map((card, i) => {
        const id = 1001 + i;
        if (!other) {
          who.hand = [...(who.hand ?? []), { id, card, charged: true }];
        }
        if (discard) {
          // From the loot discard: public, every page gets the card.
          return { kind: 'looted', player: who.id, object: id, card, text: 'from the discard' };
        }
        return { kind: 'looted', player: who.id, object: id, ...(other ? {} : { card }), private: true };
      });
      game.events = events;
    },
    { other, cards, discard },
  );
}

test('an own 3-card draw shows each card at the show spot, one at a time (20.7)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  await trackWidths(ola);
  const drawn = await recordDraws(ola);
  const landing = await recordEach(ola, '.hand-card.landing', (el) => el.querySelector('.card')?.getAttribute('data-zone'));
  await loot(ola, false, ['a_penny', 'a_dime', 'a_nickel']);
  // Near the end of its first leg the card is face up at the show spot.
  await shotWhen(ola.getByTestId('drawn-card'), 'loot-draw-show', 800);
  await ended(ola);
  await expect(ola.locator('.hand-card.landing')).toHaveCount(0);
  await shot(ola, 'loot-draw-hand');
  // Three draws, each its own card in the air, each shown large.
  expect(await drawn()).toEqual(Array(3).fill({ own: 'true', most: 1, faces: 1 }));
  const wide = await widths(ola);
  expect(wide).toHaveLength(3);
  for (const width of wide) {
    expect(width).toBeGreaterThan(150);
  }
  // Their hand cards waited a moment before they took the pointer.
  expect(await landing()).toEqual(['obj-1001', 'obj-1002', 'obj-1003']);
  const deal = ['/cardimg/assets/sounds/loot-draw.mp3', '/cardimg/assets/sounds/loot-land.mp3'];
  expect((await playedSounds(ola)).map((p) => p.replace(/-\d\.mp3$/, '.mp3'))).toEqual([...deal, ...deal, ...deal]);
});

test('another player\'s draw flies back up to their hand, with no show spot (20.7)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  await trackWidths(ola);
  const drawn = await recordDraws(ola);
  await loot(ola, true, ['', '']);
  await shotWhen(ola.getByTestId('drawn-card'), 'loot-draw-other', 300);
  await ended(ola);
  expect(await drawn()).toEqual(Array(2).fill({ own: 'false', most: 1, faces: 0 }));
  // A table card's size all the way: never shown large.
  for (const width of await widths(ola)) {
    expect(width).toBeLessThan(120);
  }
  expect((await playedSounds(ola)).map((p) => p.replace(/-\d\.mp3$/, '.mp3'))).toEqual(Array(2).fill('/cardimg/assets/sounds/loot-draw-other.mp3'));
});

test('another player\'s draw from the loot discard shows its face (20.16)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await trackWidths(ola);
  const drawn = await recordDraws(ola);
  await loot(ola, true, ['a_penny'], true);
  await shotWhen(ola.getByTestId('drawn-card'), 'loot-draw-other-discard', 300);
  await ended(ola);
  // The face is there and the card stays face up: no back shows.
  expect(await drawn()).toEqual([{ own: 'false', most: 1, faces: 1 }]);
  for (const width of await widths(ola)) {
    expect(width).toBeLessThan(120);
  }
});

test('a player death makes its sound once, a monster death none (18.8)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  await listenShakes(ola);
  const skulls = await recordEach(ola, '[data-testid="skull"]', spot);
  // Replay the view with a monster's death and the player's death.
  await feed(ola, (game) => {
    const s = window.fourSouls.store.getState();
    const top = game.view.monsters?.find((m) => m.top?.stats)?.top;
    if (!top) {
      throw new Error('no game');
    }
    const you = s.lobby.table?.you ?? 0;
    game.events = [
      { kind: 'died', player: -1, object: 999, card: top.card, prev: top.id },
      { kind: 'died', player: you },
    ];
  });
  await ended(ola);
  expect(await skulls()).toHaveLength(2);
  expect(await playedSounds(ola)).toEqual(['/cardimg/assets/sounds/player-died.mp3']);
  // The player's death shakes the table, once (20.3).
  expect(await shakes(ola)).toEqual(['table-shake']);
});

test('players who die in one update make one death sound (20.14)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  await listenShakes(ola);
  const skulls = await recordEach(ola, '[data-testid="skull"]', spot);
  // Replay the view with both players' deaths, a cents popup between
  // them, so each has its own skull effect.
  await feed(ola, (game) => {
    game.events = [
      { kind: 'died', player: 0 },
      { kind: 'gained_cents', player: 0, amount: 1 },
      { kind: 'died', player: 1 },
    ];
  });
  if (process.env.SCREENSHOTS) {
    await expect.poll(() => shakes(ola)).toHaveLength(2);
    await shot(ola, 'deaths-one-sound');
  }
  await ended(ola);
  expect(await skulls()).toHaveLength(2);
  // One sound for both; each skull still shakes the table.
  expect(await playedSounds(ola)).toEqual(['/cardimg/assets/sounds/player-died.mp3']);
  expect(await shakes(ola)).toEqual(['table-shake', 'table-shake']);
});

test('a lagging client skips small effects, never a player death (20.12)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  // A burst of 12 updates, as a client far behind gets them: the second
  // brings cents and the viewer's death, with 10 more still waiting;
  // each later one brings cents.
  const effects = await recordEffects(ola);
  const skulls = await recordEach(ola, '[data-testid="skull"]', spot);
  await feed(ola, (game, _, send) => {
    const { you } = window.fourSouls.atTable().lobby.table;
    const cents = { kind: 'gained_cents', player: you, amount: 1 };
    for (let n = 1; n <= 12; n++) {
      game.events = n === 1 ? [] : n === 2 ? [cents, { kind: 'died', player: you }] : [cents];
      send();
    }
  });
  // The skull pops.
  await shotWhen(ola.getByTestId('skull'), 'catch-up-death', 150);
  await ended(ola);
  expect(await skulls()).toHaveLength(1);
  // The death played first: the cents before it were dropped, and so
  // were those of the updates after it while 3 or more still waited.
  // The last three updates play their cents (feel.catchUp.dropMinor).
  expect(await kinds(effects)).toEqual(['deaths', 'popup', 'popup', 'popup']);
  expect(await playedSounds(ola)).toEqual(['/cardimg/assets/sounds/player-died.mp3']);
});

test('every gained soul sounds: a dead one, a bonus soul from the board, the Lost Soul (18.13, 18.14)', async ({ browser }) => {
  const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
  if (!ari) {
    throw new Error('no pages');
  }
  await listenSounds(ari);
  const effects = await recordEffects(ari);
  const flights = await recordEach(ari, `${flying} .card`, (el) => el.getAttribute('aria-label'));
  // Show a bonus soul card on the board first, then replay a monster's
  // death, the soul it gives its player (prev: 999), the bonus soul
  // leaving the board, and the Lost Soul becoming a soul.
  await feed(ari, (game, _, send) => {
    const { bonus_souls } = game.view;
    game.view.bonus_souls = [{ id: 996, card: 'bonus_soul', charged: false }];
    send();
    game.view.bonus_souls = bonus_souls;
    const first = game.view.monsters?.[0];
    const old = first?.top;
    if (!first || !old) {
      throw new Error('no game');
    }
    delete first.top;
    const { you } = window.fourSouls.atTable().lobby.table;
    game.events = [
      { kind: 'died', player: -1, object: 999, card: old.card, prev: old.id },
      { kind: 'gained_soul', player: you, object: 997, card: old.card, prev: 999 },
      { kind: 'gained_soul', player: you, object: 995, card: 'bonus_soul', text: 'bonus soul' },
      { kind: 'gained_soul', player: you, object: 994, card: 'lost_soul' },
    ];
    send();
  });
  await ended(ari);
  // The dead one and the bonus soul fly to the player; the Lost Soul,
  // which comes from no place on the table, only sounds (18.14).
  expect(await kinds(effects)).toEqual(['deaths', 'fly', 'fly', 'sound']);
  expect(await flights()).toHaveLength(2);
  expect(await playedSounds(ari)).toEqual([
    '/cardimg/assets/sounds/soul-gain.mp3',
    '/cardimg/assets/sounds/soul-gain.mp3',
    '/cardimg/assets/sounds/soul-gain.mp3',
  ]);
});

// The Clicker: "Replace your character with it and your starting item
// with the chosen card's starting item." The old two leave the game, to
// no pile: they fade in place (owner, step 37, question 5).
for (const calm of [false, true]) {
  test(`cards that leave the game fade where they lie, with no flight${calm ? ', with reduced motion too' : ''} (37.9)`, async ({ browser }) => {
    const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
    if (!ari) {
      throw new Error('no pages');
    }
    if (calm) {
      await ari.emulateMedia({ reducedMotion: 'reduce' });
    }
    // The table before: a starting item of its own object.
    await feed(ari, (game) => {
      const { you } = window.fourSouls.atTable().lobby.table;
      const me = game.view.players.find((p) => p.id === you);
      if (!me) {
        throw new Error('no player');
      }
      me.in_play = [{ ...me.character, id: 1901, card: 'the_d6', role: 1 }];
    });
    // The item's own pop-in ends first.
    await untilCardsStill(ari);
    await feed(ari, (game, _, send) => {
      const { you } = window.fourSouls.atTable().lobby.table;
      const me = game.view.players.find((p) => p.id === you);
      const item = me?.in_play?.[0];
      if (!me || !item) {
        throw new Error('no item');
      }
      const old = me.character;
      me.character = { ...old, id: 1902, card: 'samson' };
      me.in_play = [];
      game.events = [
        { kind: 'discarded', player: you, card: item.card, text: 'outside the game', prev: item.id },
        { kind: 'character_dealt', player: you, object: 1902, card: 'samson', text: 'replaced', ...(old.id ? { prev: old.id } : {}) },
      ];
      // Every frame: how much each old card shows, where it is, and any
      // flying card, until the next view.
      const w = window as unknown as { fades: { item: number; character: number; x: number; fly: boolean }[] };
      w.fades = [];
      const shows = (id: number) => document.querySelector(`[data-zone="obj-${String(id)}"]`);
      const frame = () => {
        const a = shows(item.id);
        const b = shows(old.id);
        if (a && b) {
          const box = a.getBoundingClientRect();
          w.fades.push({ item: Number(getComputedStyle(a).opacity), character: Number(getComputedStyle(b).opacity), x: box.x + box.width / 2, fly: !!document.querySelector('.effect-fly') });
        }
        if (!shows(1902)) {
          requestAnimationFrame(frame);
        }
      };
      requestAnimationFrame(frame);
      send();
    });
    const samson = ari.locator('.player-bottom [data-zone="obj-1902"]');
    await expect(samson).toBeVisible();
    await expect(samson).toHaveCSS('opacity', '1'); // the new card is no longer faded
    await expect(ari.locator('[data-zone="obj-1901"]')).toHaveCount(0);
    const fades = await ari.evaluate(() => (window as unknown as { fades: { item: number; character: number; x: number; fly: boolean }[] }).fades);
    expect(fades.some((f) => f.fly)).toBe(false);
    for (const of of ['item', 'character'] as const) {
      const seen = fades.map((f) => f[of]);
      expect(seen[0]).toBeGreaterThan(0.9);
      expect(Math.min(...seen)).toBeLessThan(0.2);
      expect(seen.every((o, i) => i === 0 || o <= (seen[i - 1] ?? 1))).toBe(true);
    }
    const xs = fades.map((f) => f.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1);
  });
}

// Gone is one frame of cards that go to their discards: the flying card,
// by its effect's key and its centre, and which of the watched table
// cards still show, by their objects.
interface Gone {
  key: number;
  x: number;
  y: number;
  shows: number[];
}

// arrived waits until a table card has popped in.
async function arrived(page: Page, id: number): Promise<void> {
  const card = page.locator(`[data-zone="obj-${String(id)}"]`);
  await expect(card).toHaveCSS('opacity', '1');
  await expect(card).toHaveCSS('transform', 'none');
}

// watchGone records every frame in window.gone, for 15 s.
async function watchGone(page: Page, cards: number[]): Promise<void> {
  await page.evaluate((cards) => {
    const w = window as unknown as Window & { gone: Gone[] };
    w.gone = [];
    const end = performance.now() + 15_000;
    const frame = () => {
      const el = document.querySelector('.effect-fly .card');
      if (el) {
        const r = el.getBoundingClientRect();
        const shows = cards.filter((id) => {
          const c = document.querySelector(`[data-zone="obj-${String(id)}"]`);
          return c?.checkVisibility({ visibilityProperty: true, opacityProperty: true });
        });
        w.gone.push({ key: w.fourSouls.store.getState().playing?.key ?? 0, x: r.left + r.width / 2, y: r.top + r.height / 2, shows });
      }
      if (performance.now() < end) {
        requestAnimationFrame(frame);
      }
    };
    requestAnimationFrame(frame);
  }, cards);
}

// flights are the watched frames, one list for each flight.
async function flights(page: Page): Promise<Gone[][]> {
  const gone = await page.evaluate(() => (window as unknown as { gone: Gone[] }).gone);
  const keys = [...new Set(gone.map((g) => g.key))];
  return keys.map((k) => gone.filter((g) => g.key === k));
}

// R-MECH-23: "Destroy: … move it to discard", each to its own deck's pile
// (R-ZONE-06); a bonus soul has none. The owner (2026-12-28): the card
// flies to its discard; what no pile takes fades.
for (const calm of [false, true]) {
  test(`destroyed cards land on their discards; a bonus soul fades${calm ? ', with reduced motion too' : ''} (37.30)`, async ({ browser }) => {
    const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
    if (!ari) {
      throw new Error('no pages');
    }
    if (calm) {
      await ari.emulateMedia({ reducedMotion: 'reduce' });
    }
    // The table before: the viewer's item, trinket and bonus soul, and the
    // other player's curse.
    const shop = await feed(ari, (game) => {
      const s = window.fourSouls.inGame();
      const you = s.lobby.table?.you ?? 0;
      const me = game.view.players.find((p) => p.id === you);
      const other = game.view.players.find((p) => p.id !== you);
      const top = game.view.shop?.[0]?.top;
      if (!me || !other || !top) {
        throw new Error('no table');
      }
      me.in_play = [
        { id: 1911, card: 'the_d6', role: 2, charged: true },
        { id: 1912, card: 'swallowed_penny', role: 2, charged: true },
        { id: 1914, card: 'soul_of_envy', role: 5, charged: false },
      ];
      me.souls = 1;
      other.in_play = [{ id: 1913, card: 'curse_of_loss', role: 6, charged: false }];
      return top.id;
    });
    await arrived(ari, 1912);
    const at = (id: number) => centre(ari, `[data-zone="obj-${String(id)}"]`);
    const pile = (kind: string) => centre(ari, `[data-zone="discard-${kind}"]`);
    const treasure = await pile('treasure');
    const ways = [
      { from: await at(1911), to: treasure },
      { from: await at(1912), to: await pile('loot') },
      { from: await at(1913), to: await pile('monster') },
      { from: await at(shop), to: treasure },
    ];
    const cards = [1911, 1912, 1913, shop];
    await watchGone(ari, cards);
    const effects = await recordEffects(ari);
    await feed(ari, (after) => {
      const s = window.fourSouls.inGame();
      const you = s.lobby.table?.you ?? 0;
      const first = after.view.shop?.[0];
      const top = first?.top;
      const other = after.view.players.find((p) => p.id !== you);
      if (!top || !other) {
        throw new Error('no table');
      }
      for (const p of after.view.players) {
        p.in_play = [];
        p.souls = 0;
      }
      delete first.top;
      // The piles as the engine leaves them: treasure, loot, monster.
      after.view.discards = [{ id: 1924, card: top.card, charged: false }, { id: 1922, card: 'swallowed_penny', charged: false }, { id: 1923, card: 'curse_of_loss', charged: false }, null];
      after.view.discard_sizes = [2, 1, 1, 0];
      const events = [
        { kind: 'destroyed', player: you, object: 1921, card: 'the_d6', prev: 1911 },
        { kind: 'destroyed', player: you, object: 1922, card: 'swallowed_penny', prev: 1912 },
        { kind: 'destroyed', player: other.id, object: 1923, card: 'curse_of_loss', prev: 1913 },
        { kind: 'destroyed', player: -1, object: 1924, card: top.card, prev: top.id },
        { kind: 'destroyed', player: you, object: 1925, card: 'soul_of_envy', prev: 1914 },
      ];
      after.events = events;
    });
    await shotWhen(ari.getByTestId('effect-fly'), `destroyed-flies${calm ? '-calm' : ''}`, 200);
    await untilIdle([ari]);
    await expect(ari.locator('[data-zone="obj-1914"]')).toHaveCount(0);
    const got = await flights(ari);
    expect(await kinds(effects)).toEqual(['fly', 'fly', 'fly', 'fly', 'leave']);
    expect(got).toHaveLength(4);
    got.forEach((f, i) => {
      const way = ways[i];
      if (!way) {
        throw new Error('no way');
      }
      // With reduced motion the card shows at its pile, and never moves.
      expect(near(f[0], calm ? way.to : way.from), `${String(i)} starts`).toBe(true);
      expect(near(f.at(-1), way.to), `${String(i)} lands`).toBe(true);
      // Its place shows it no more; the next ones still do.
      expect(f.at(-1)?.shows, `${String(i)} shows`).toEqual(cards.slice(i + 1));
    });
    // What landed last is the top of each pile.
    await expect(ari.locator('[data-zone="discard-treasure"] [data-zone="obj-1924"]')).toBeVisible();
    await expect(ari.locator('[data-zone="discard-loot"] [data-zone="obj-1922"]')).toBeVisible();
    await expect(ari.locator('[data-zone="discard-monster"] [data-zone="obj-1923"]')).toBeVisible();
  });
}

// Punching Bag: "This item can be attacked." It dies, is destroyed, and
// goes to its pile after its rewards (R-MECH-05, R-DEATH-08), here in the
// same update and in later ones. One card, one motion (ADR 012).
for (const later of [false, true]) {
  test(`an attackable item that dies flies once, to its discard${later ? ', also in later updates' : ''} (37.30)`, async ({ browser }) => {
    const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
    if (!ari) {
      throw new Error('no pages');
    }
    await feed(ari, (game) => {
      const s = window.fourSouls.inGame();
      const me = game.view.players.find((p) => p.id === s.lobby.table?.you);
      if (!me) {
        throw new Error('no player');
      }
      me.in_play = [{ id: 1911, card: 'punching_bag', role: 2, charged: true }];
    });
    await arrived(ari, 1911);
    const you = await ari.evaluate(() => window.fourSouls.atTable().lobby.table.you);
    const item = await centre(ari, '[data-zone="obj-1911"]');
    const to = await centre(ari, '[data-zone="discard-treasure"]');
    await watchGone(ari, [1911]);
    const effects = await recordEffects(ari);
    await feed(ari, (game, [you, later], send) => {
      for (const p of game.view.players) {
        p.in_play = [];
      }
      const died = [
        { kind: 'object_died', player: -1, object: 1920, card: 'punching_bag', prev: 1911, text: 'item' },
        { kind: 'destroyed', player: you, object: 1920, card: 'punching_bag', prev: 1911 },
      ];
      const reward = [{ kind: 'gained_cents', player: you, amount: 5 }];
      const discarded = [{ kind: 'discarded', player: -1, object: 1921, card: 'punching_bag', prev: 1920 }];
      if (later) {
        game.events = died;
        send();
        game.events = reward;
        send();
      }
      game.view.discards[0] = { id: 1921, card: 'punching_bag', charged: false };
      game.events = later ? discarded : [...died, ...reward, ...discarded];
      send();
    }, [you, later] as const);
    await untilIdle([ari]);
    await expect(ari.locator('[data-zone="discard-treasure"] [data-zone="obj-1921"]')).toBeVisible();
    const got = await flights(ari);
    expect(await kinds(effects)).toEqual(['popup', 'fly']);
    expect(got).toHaveLength(1);
    // A later flight starts at the player's area, as it is without the item.
    const area = await centre(ari, `[data-zone="player-${String(you)}"]`);
    expect(near(got[0]?.[0], later ? area : item)).toBe(true);
    expect(near(got[0]?.at(-1), to)).toBe(true);
    expect(got[0]?.every((g) => g.shows.length === 0)).toBe(true);
  });
}

test('each gained treasure flies in with its sound; a trinket and a starting item do not (18.9)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  const flights = await recordEach(ola, `${flying} .card`, (el) => el.getAttribute('aria-label'));
  // Replay the view with a shop buy, a treasure from the deck, and the
  // silent gains: a starting item and a trinket.
  const gained = await feed(ola, (game) => {
    const s = window.fourSouls.store.getState();
    const [bought, other] = (game.view.shop ?? []).map((slot) => slot.top?.card);
    if (!bought || !other) {
      throw new Error('no game');
    }
    const you = s.lobby.table?.you ?? 0;
    game.events = [
      { kind: 'purchased', player: you, object: 1001, card: bought },
      { kind: 'gained_treasure', player: you, object: 1002, card: other },
      { kind: 'gained_treasure', player: you, object: 1003, card: other, text: 'starting item' },
      { kind: 'gained_item', player: you, object: 1004, card: other },
    ];
    return [bought, other].map((ref) => s.cards.get(ref)?.name ?? ref);
  });
  await ended(ola);
  // The starting item flies too, with no sound (20.22); the trinket is
  // the loot card just played, and pops in.
  expect(await flights()).toEqual([gained[0], gained[1], gained[1]]);
  // One sound per treasure: the shop buy and the deck's.
  expect(await playedSounds(ola)).toEqual(Array(2).fill('/cardimg/assets/sounds/treasure-gain.mp3'));
});

// TurnWatch is what watchTurn saw of the next turn: its banner while
// the turn is drawn, the loot draw, and the game when it passed.
interface TurnWatch {
  banner: boolean;
  draw: boolean;
  pass: { step: number; turn: number; active: number; you: number } | null;
}

// watchTurn watches the page for a turn after turn, from now on, on
// every change to the page (19.246). It notes the turn banner while the
// new turn is drawn, and the turn's loot draw. With pass, it also
// clicks Pass on the first change where Pass is live under that banner,
// and keeps the game then. It runs in the page: the turn is drawn 1 s
// into the banner, which goes at 1.75 s. A wait from the test missed
// that 0.75 s under the load of a full run.
async function watchTurn(page: Page, turn: number, pass: boolean): Promise<void> {
  await page.evaluate(
    ({ turn, pass, stack, label }) => {
      const w = window as unknown as Window & { turnWatch: TurnWatch };
      w.turnWatch = { banner: false, draw: false, pass: null };
      const check = () => {
        const s = w.fourSouls.store.getState();
        if ((s.game?.view.turn.number ?? 0) <= turn) {
          return;
        }
        const got = w.turnWatch;
        got.draw ||= document.querySelector('[data-testid="effect-draw"]') !== null;
        if (!document.querySelector('[data-testid="turn-banner"]')) {
          return;
        }
        got.banner = true;
        const button = [...document.querySelectorAll(`aside[aria-label="${stack}"] button`)].find((x) => x.textContent === label);
        if (!pass || got.pass || !(button instanceof HTMLButtonElement) || button.disabled) {
          return;
        }
        got.pass = { step: s.game?.step ?? -1, turn: s.game?.view.turn.number ?? 0, active: s.game?.view.turn.active ?? -1, you: s.lobby.table?.you ?? -2 };
        button.click();
      };
      new MutationObserver(check).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      check();
    },
    { turn, pass, stack: tr('stack.title'), label: tr('stack.pass') },
  );
}

function turnWatch(page: Page): Promise<TurnWatch> {
  return page.evaluate(() => (window as unknown as { turnWatch: TurnWatch }).turnWatch);
}

test('a turn starts with its banner; a pass during it is accepted (20.8)', async ({ browser }) => {
  const pages = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  const active = await activePage(pages, click);
  const next = otherPage(pages, active);
  await listenSounds(next);
  await listenSounds(active);
  const before = await seen(next);
  // The banner is visual only: a pass during it works as always. The
  // page itself clicks Pass on the first change Pass is live while the
  // banner still shows (watchTurn, 19.246). Pass is live there whatever
  // the deal: the new active player's character was just recharged, and
  // its tap needs no target, so the server never passes for them
  // (TestTurnStartPriority, 19.125). A start-of-turn trigger (Eve's The
  // Curse) waits on the stack under that priority; the pass is accepted
  // the same.
  await watchTurn(next, before.turn, true);
  await watchTurn(active, before.turn, false);
  await endTurn(active);
  // The end of the turn waits for answers; then both see the banner.
  await settle(pages, click, async () => (await seen(next)).turn > before.turn);
  await shot(next, 'turn-banner-hold');
  await expect.poll(async () => (await turnWatch(next)).pass).not.toBeNull();
  const { pass: at } = await turnWatch(next);
  if (!at) {
    throw new Error('no pass during the banner');
  }
  expect(at.turn).toBeGreaterThan(before.turn);
  expect(at.active).toBe(at.you);
  expect((await turnWatch(active)).banner).toBe(true);
  // The server took the pass: the game moved on, with no error.
  await expect.poll(async () => (await seen(next)).step).toBeGreaterThan(at.step);
  await expect(next.locator('.action-error')).toHaveText('');
  await shot(next, 'turn-banner-pass');
  // Once the others pass too, the turn's loot draw follows.
  await settle(pages, click, async () => (await turnWatch(next)).draw);
  await shot(next, 'turn-banner-draw', 600);
  await expect(next.getByTestId('turn-banner')).toHaveCount(0);
  await shot(next, 'turn-banner-after');
  // Only the new active player hears the turn start (20.17).
  const turnStart = '/cardimg/assets/sounds/turn-start.mp3';
  expect((await playedSounds(next)).filter((f) => f === turnStart)).toEqual([turnStart]);
  expect((await playedSounds(active)).filter((f) => f === turnStart)).toEqual([]);
});

// cueTimes records when End turn's cue plays from now on, in ms of the
// page's clock (20.10). Each sound still plays.
async function cueTimes(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { cues: number[] };
    w.cues = [];
    window.fourSouls.sounds.hear((url) => {
      if (url.endsWith('/end-turn-cue.mp3')) {
        w.cues.push(performance.now());
      }
    });
  });
}

function cues(page: Page): Promise<number[]> {
  return page.evaluate(() => (window as unknown as { cues: number[] }).cues);
}

// feedTurn plays the viewer's game again as the next update and says
// when, in ms of the page's clock (20.10). done allows only passing and
// ending the turn; else the turn's own intents, saved on the first
// call, with an attack added, so a play is left whatever the deal.
// later adds to the turn's number, as a later own turn.
async function feedTurn(page: Page, done: boolean, later = 0): Promise<number> {
  return feed(
    page,
    (game, { done, later }) => {
      const w = window as unknown as Window & {
        fed?: { allowed: SentIntent[]; turn: number };
      };
      const s = w.fourSouls.atTable();
      const you = s.lobby.table?.you ?? 0;
      const fed = (w.fed ??= { allowed: game.allowed ?? [], turn: game.view.turn.number });
      const own = fed.allowed.some((a) => a.kind === 5) ? fed.allowed : [...fed.allowed, { player: you, kind: 5 }];
      const allowed = done ? fed.allowed.filter((a) => a.kind === 0 || a.kind === 1) : own;
      const view = { ...game.view, turn: { ...game.view.turn, number: fed.turn + later } };
      game.allowed = allowed;
      game.view = view;
      return performance.now();
    },
    { done, later },
  );
}

test('End turn turns green once nothing is left, and cues once per turn (20.10)', async ({ browser }) => {
  const pages = await startGame(browser, ['Ari', 'Bo'], { animations: true });
  const active = await activePage(pages, click);
  const button = endTurnButton(active);
  await expect(button).toBeEnabled();
  await cueTimes(active);
  await active.mouse.move(600, 300);

  // A play is left: yellow, no cue.
  await feedTurn(active, false);
  await expect(button).toHaveAttribute('data-look', 'turn');
  await shot(active, 'end-turn-plays');
  // Nothing left: green, and the cue about 1.5 s later.
  const first = await feedTurn(active, true);
  await expect(button).toHaveAttribute('data-look', 'done');
  await expect(button).toHaveClass(/idle/);
  await shot(active, 'end-turn-done');
  await button.hover();
  await shot(active, 'end-turn-done-hover', feel.endTurn.hoverTime * 1000 + 100);
  await active.mouse.move(600, 300);
  await expect.poll(() => cues(active)).toHaveLength(1);
  const [cue = 0] = await cues(active);
  expect(cue - first).toBeGreaterThan(feel.endTurn.cue * 1000 - 100);

  // The same turn: a play comes and goes; no second cue.
  await feedTurn(active, false);
  await expect(button).toHaveAttribute('data-look', 'turn');
  await feedTurn(active, true);
  await expect(button).toHaveAttribute('data-look', 'done');
  // A later own turn has its own cue. A second cue of the first turn
  // would have come before it.
  const next = await feedTurn(active, true, 1);
  await expect.poll(() => cues(active)).toHaveLength(2);
  const [, second = 0] = await cues(active);
  expect(second - next).toBeGreaterThan(feel.endTurn.cue * 1000 - 100);
});

test('End turn skips its cue if a play became possible meanwhile (20.10)', async ({ browser }) => {
  const pages = await startGame(browser, ['Cy', 'Di'], { animations: true });
  const active = await activePage(pages, click);
  await expect(endTurnButton(active)).toBeEnabled();
  await cueTimes(active);
  await feedTurn(active, true);
  await expect(endTurnButton(active)).toHaveAttribute('data-look', 'done');
  // A play comes back before the cue: that turn stays silent.
  await feedTurn(active, false);
  await expect(endTurnButton(active)).toHaveAttribute('data-look', 'turn');
  // The next own turn cues; the skipped one would have come first.
  const next = await feedTurn(active, true, 1);
  await expect.poll(() => cues(active)).toHaveLength(1);
  const [cue = 0] = await cues(active);
  expect(cue - next).toBeGreaterThan(feel.endTurn.cue * 1000 - 100);
});

// feedCents plays the viewer's game again as the next update, with
// their cents changed by n (20.11), and says what they were.
async function feedCents(page: Page, n: number): Promise<{ was: number; at: number }> {
  return feed(page, (game, n) => {
    const s = window.fourSouls.atTable();
    const you = s.lobby.table?.you ?? 0;
    const me = game.view.players.find((p) => p.id === you);
    if (!me) {
      throw new Error('no game');
    }
    const was = me.cents;
    me.cents += n;
    const at = performance.now();
    return { was, at };
  }, n);
}

// countSteps records each number the own coin counter shows from now
// on, with when, in window.counts (20.11); it stops the one before.
async function countSteps(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { counts: { n: number; at: number }[]; counter?: MutationObserver };
    w.counts = [];
    w.counter?.disconnect();
    const el = document.querySelector('.own-coins .count');
    if (!el) {
      throw new Error('no coin counter');
    }
    w.counter = new MutationObserver(() => {
      w.counts.push({ n: Number(el.getAttribute('data-count')), at: performance.now() });
    });
    w.counter.observe(el, { attributes: true, attributeFilter: ['data-count'] });
  });
}

function counts(page: Page): Promise<{ n: number; at: number }[]> {
  return page.evaluate(() => (window as unknown as { counts: { n: number; at: number }[] }).counts);
}

test('a +3¢ counts 1, 2, 3, a step at a time (20.11)', async ({ browser }) => {
  const pages = await startGame(browser, ['Ari', 'Bo'], { animations: true });
  const active = await activePage(pages, click);
  await expect(endTurnButton(active)).toBeEnabled();
  const coins = active.locator('.own-coins .count');
  // Whatever the deal gave, the counter is done counting first.
  const cents = await active.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = s.game;
    return game?.view.players.find((p) => p.id === (s.lobby.table?.you ?? 0))?.cents ?? -1;
  });
  await expect(coins).toHaveAttribute('data-count', String(cents));
  await countSteps(active);
  const { was, at } = await feedCents(active, 3);
  expect(was).toBe(cents);
  await expect(coins).toHaveAttribute('data-count', String(cents + 3));
  const steps = await counts(active);
  expect(steps.map((s) => s.n)).toEqual([cents + 1, cents + 2, cents + 3]);
  // 0.2 s apart (ADR 027 "Counters"), so the second is 0.2 s after the
  // change at least, and the third 0.4 s. Not from step to step: a step
  // drawn late has the next one sooner after it (19.324). A timer may
  // round a millisecond down.
  const [, b = 0, c = 0] = steps.map((s) => s.at);
  expect(b - at).toBeGreaterThan(feel.count.step * 1000 - 2);
  expect(c - at).toBeGreaterThan(feel.count.step * 2000 - 3);
  await shot(active, 'cents-counted');

  // Down by 2: two steps, the other way.
  await countSteps(active);
  await feedCents(active, -2);
  await expect(coins).toHaveAttribute('data-count', String(cents + 1));
  expect((await counts(active)).map((s) => s.n)).toEqual([cents + 2, cents + 1]);
});

test('a buy previews its cost on the cents counter while hovered (20.11)', async ({ browser }) => {
  const pages = await startGame(browser, ['Cy', 'Di'], { animations: true });
  const active = await activePage(pages, click);
  await until(active, may(Intent.purchase));
  await expect(turnAction(active, 'Buy')).toBeEnabled();
  await active.keyboard.press('b');
  await untilPick(pages, click, active, Purpose.purchase);
  await expect(tablePicks(active).first()).toBeVisible();
  const coins = active.locator('.own-coins');
  await expect(coins.locator('.cents-cost')).toHaveCount(0);
  // The treasure deck's top costs the base price whatever the deal.
  await active.locator('[data-zone="deck-treasure"] .card').hover();
  await expect(coins.locator('.cents-cost')).toHaveText('−10');
  await expect(coins.getByRole('status', { name: tr('table.cents_cost', { n: 10 }) })).toBeVisible();
  await shot(active, 'cents-cost-preview');
  await active.mouse.move(5, 5);
  await expect(coins.locator('.cents-cost')).toHaveCount(0);
});
