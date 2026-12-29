// Event playback and animations (7.6). Every game here plays with
// animations on: they are what each test checks (22.6).
import type { Locator, Page } from '@playwright/test';
import type { GameEvent, Intent as SentIntent } from '../../frontend/src/protocol';
import { expect, test } from './fixtures';
import { feel } from '../../frontend/src/feel';
import { startGame } from './game';
import { shot } from './shot';
import { tr } from './locale';
import { activePage, click, endTurn, endTurnButton, Intent, may, Purpose, seen, settle, tablePicks, turnAction, until, untilPick } from './turn';

// listenSounds records the file of every sound played from now on, in
// window.played (15.50). Each sound still plays.
async function listenSounds(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { played: string[] };
    w.played = [];
    window.fourSouls.sounds.hear((url) => w.played.push(url));
  });
}

// thrownBox is where the i-th thrown die is now.
function thrownBox(page: Page, i: number) {
  return page.getByTestId('thrown-die').nth(i).boundingBox();
}

function played(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { played: string[] }).played);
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
  // and a looted card, as fast as the page takes them. The order and what
  // a longer burst drops are unit tests (playback.test.ts); here the
  // table must keep its cards (FR-98).
  await kai.evaluate(() => {
    const store = window.fourSouls.store;
    const s = store.getState();
    const you = s.lobby.table?.you ?? 0;
    for (let n = 2; n <= 6; n++) {
      const game = structuredClone(s.game);
      if (!game) {
        throw new Error('no game');
      }
      game.view.turn.number = n;
      s.receive({
        type: 'update',
        data: {
          ...game,
          step: n,
          events: [
            { kind: 'dice_rolled', player: you, amount: (n % 6) + 1, label: { key: 'event.roll' } },
            { kind: 'looted', player: you, object: 1000 + n },
          ],
        },
      });
    }
  });
  await expect(kai.getByTestId('effect-dice')).toBeVisible();
  // Let the dice settle for the picture.
  await shot(kai, 'effect-dice', 300);
  // A draw plays between throws only briefly in a fast burst: look for
  // it on every frame (15.62, 20.7).
  await kai.waitForFunction(() => document.querySelector('[data-testid="effect-draw"]') !== null);
  await expect(kai.getByRole('main', { name: tr('game.turn', { n: 6 }) })).toBeVisible({ timeout: 15_000 });
  await expect(kai.locator('.effects')).toHaveCount(0);
  await expect(character).toHaveAttribute('data-mark', 'kept');
  await expect(character).toHaveCSS('opacity', '1');
});

test('a thrown die falls, bounces and lands on the engine\'s value (15.62)', async ({ browser }) => {
  const [mira] = await startGame(browser, ['Mira', 'Noor'], { animations: true });
  if (!mira) {
    throw new Error('no pages');
  }
  await listenSounds(mira);
  // Replay the view with one fresh attack roll of a 4.
  await mira.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    if (!game) {
      throw new Error('no game');
    }
    const you = s.lobby.table?.you ?? 0;
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [{ kind: 'dice_rolled', player: you, amount: 4, label: { key: 'event.attack_roll' } }] } });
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
  // It clattered on the table as it landed (15.69). The clatter keeps
  // real time, not the paused throw: wait for it before the throw ends,
  // or the ended effect takes its timer along (19.34).
  await expect.poll(() => played(mira)).toEqual(['/cardimg/assets/sounds/dice-roll.mp3']);
  await effect.evaluate((el) => {
    for (const a of el.getAnimations({ subtree: true })) {
      a.play();
    }
  });
  await expect(mira.locator('.effects')).toHaveCount(0);
  expect(await played(mira)).toEqual(['/cardimg/assets/sounds/dice-roll.mp3']);
});

test('a roll of several dice throws every die, each with its clatter (19.39)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  // Replay the view with a reroll of 4 dice, as Mutant Spider's.
  await ola.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    if (!game) {
      throw new Error('no game');
    }
    const you = s.lobby.table?.you ?? 0;
    const events = [{ kind: 'dice_rolled', player: you, amount: 2, dice: [2, 6, 3, 5], text: 'reroll' }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  const effect = ola.getByTestId('effect-dice');
  await expect(effect).toBeAttached();
  const thrown = ola.getByTestId('thrown-die');
  // Each die clatters as it lands, one after another; the clatters keep
  // real time, so wait for them before pausing the throw.
  await expect.poll(() => played(ola)).toEqual(Array(4).fill('/cardimg/assets/sounds/dice-roll.mp3'));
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
  expect(await played(ola)).toHaveLength(4);
});

// attack replays the view with one hit of the own character on the
// first monster, whose HP is amount lower after it (at least 0), or
// left when given. cents: the player then gains that many, in the same
// update (20.4).
async function attack(page: Page, amount = 1, left?: number, cents = 0): Promise<{ character: number; monster: number; hp: number }> {
  return page.evaluate(([amount, left, cents]) => {
    const store = window.fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table?.you ?? 0;
    const character = game?.view.players.find((p) => p.id === you)?.character;
    const monster = game?.view.monsters?.find((m) => m.top?.stats)?.top;
    if (!game || !character || !monster?.stats) {
      throw new Error('no game');
    }
    const hp = monster.stats.hp;
    monster.stats.hp = left ?? Math.max(hp - amount, 0);
    s.receive({
      type: 'update',
      data: {
        ...game,
        step: game.step + 1,
        events: [
          { kind: 'damaged', player: -1, object: monster.id, amount, source: character.id, text: 'combat' },
          ...(cents > 0 ? [{ kind: 'gained_cents', player: you, amount: cents }] : []),
        ],
      },
    });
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

// box is where an element is on screen.
async function box(el: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await el.boundingBox();
  if (!b) {
    throw new Error('no box');
  }
  return b;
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
  expect(await played(vee)).toEqual([]);
  // Contact: the strike's end lands the hit with its sound. The target
  // is still home; the attacker overlaps it, short of its centre.
  await seek(vee, 'strike', 'finish');
  await expect(vee.getByTestId('burst')).toHaveText('−1');
  expect(await played(vee)).toEqual(['/cardimg/assets/sounds/attack-hit-1.mp3']);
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
  const ids = await attack(vee, 4);
  await expect(vee.getByTestId('burst')).toHaveText('−4');
  expect(await played(vee)).toEqual(['/cardimg/assets/sounds/attack-hit-3.mp3']);
  // A large, lethal hit, but nothing shakes (20.3).
  expect(await shakes(vee)).toEqual([]);
  await expect(vee.getByTestId('lunge')).toHaveCount(0);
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
  expect(await played(vee)).toEqual(['/cardimg/assets/sounds/attack-hit-1.mp3']);
  const near = await shakes(vee);
  expect(near.filter((id) => id === 'hit-shake').length).toBeGreaterThan(0);
  // The table shakes only when the hit kills.
  expect(near.includes('table-shake')).toBe(small.hp <= 1);
  // 4 damage: the large burst and sound; this one kills.
  const large = await hitAndShoot(vee, 4, 'hit-size-3', 0);
  expect(large.size).toBe('3');
  expect(large.width).toBeGreaterThan(small.width * 1.3);
  expect(await played(vee)).toEqual(['/cardimg/assets/sounds/attack-hit-3.mp3']);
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
  // The own character's ability deals 1 damage to two monsters and to
  // its own player.
  const ids = await mo.evaluate(() => {
    const s = window.fourSouls.atTable();
    const game = structuredClone(s.game);
    const you = s.lobby.table.you;
    const me = game.view.players.find((p) => p.id === you);
    const tops = (game?.view.monsters ?? []).flatMap((m) => (m.top?.stats ? [m.top] : [])).slice(0, 2);
    if (!game || !me || tops.length < 2) {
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
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
    return { character: me.character.id, monsters: tops.map((t) => t.id), hps };
  });
  // A shot flies from the source to each target.
  await expect(mo.getByTestId('shot')).toHaveCount(3);
  if (process.env.SCREENSHOTS) {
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
  // Every target bursts at once.
  await expect(mo.getByTestId('burst')).toHaveCount(3);
  // One fireball for all shots: the cast as they leave, the impact as
  // they land.
  expect(await played(mo)).toEqual(['/cardimg/assets/sounds/effect-cast.mp3', '/cardimg/assets/sounds/effect-impact.mp3']);
  // The bursts pop.
  await shot(mo, 'damage-bursts', 200);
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
  // An attack, then a gain of cents in the same update.
  const ids = await attack(vee, 1, undefined, 3);
  await expect(vee.getByTestId('lunge')).toBeVisible();
  await seek(vee, 'strike', 'finish');
  const number = vee.getByTestId('burst');
  await expect(number).toHaveText('−1');
  // The number is held where it starts, yet playback goes on: the next
  // effect plays while it shows. It stays 3 s in all.
  await expect(vee.getByTestId('effect-popup')).toBeVisible();
  await expect(number).toHaveCount(1);
  const { grow, hold, fade } = feel.burst;
  expect(await number.evaluate((el) => el.getAnimations()[0]?.effect?.getTiming().duration)).toBe((hold + fade) * 1000);
  await seek(vee, 'burst', burstPart(grow));
  await shot(vee, 'damage-number-stays');
  // Two more hits on the same card, while its first number shows: the
  // numbers stack, none on another.
  await expect(vee.locator('.effects')).toHaveCount(0);
  await vee.evaluate((monster) => {
    const store = window.fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    if (!game) {
      throw new Error('no game');
    }
    const events = [1, 2].map(() => ({ kind: 'damaged', player: -1, object: monster, amount: 1 }));
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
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
  const id = await ola.evaluate(() => {
    const store = window.fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    const slot = game?.view.monsters?.find((m) => m.top?.stats);
    const top = slot?.top;
    if (!game || !slot || !top) {
      throw new Error('no game');
    }
    slot.top = undefined;
    const events = [{ kind: 'died', player: -1, object: 999, card: top.card, prev: top.id }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
    return top.id;
  });
  const monster = ola.locator(`[data-zone="obj-${String(id)}"]`);
  await expect(ola.getByTestId('skull')).toBeVisible();
  await expect(monster).toBeVisible();
  // The skull pops.
  await shot(ola, 'death-skull', 250);
  await expect(monster).toHaveCount(0);
  await expect(ola.locator('.effects-trail > *')).toHaveCount(0);
});

test('a deck attack places the monster in its slot before the attack roll', async ({ browser }) => {
  const [dax] = await startGame(browser, ['Dax', 'Ivo'], { animations: true });
  if (!dax) {
    throw new Error('no pages');
  }
  // Replay the slot pick of a deck attack: the revealed card covers the
  // first slot, the attack starts, and the first roll is made.
  const ids = await dax.evaluate(() => {
    const store = window.fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table?.you ?? 0;
    const [first, second] = game?.view.monsters ?? [];
    const old = first?.top;
    if (!game || !first || !old || !second?.top) {
      throw new Error('no game');
    }
    const top = { ...second.top, id: 990 };
    first.top = top;
    const events = [
      { kind: 'card_revealed', player: -1, object: top.id, card: top.card },
      { kind: 'attack_target', player: you, object: top.id, card: top.card },
      { kind: 'dice_rolled', player: you, amount: 4, label: { key: 'event.attack_roll' } },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
    return { old: old.id, top: top.id };
  });
  // The card flies to the slot and stays there while the dice rolls.
  await expect(dax.getByTestId('effect-dice')).toBeVisible({ timeout: 5000 });
  // Let the dice settle for the picture.
  await shot(dax, 'deck-attack-roll', 300);
  const placed = dax.getByTestId('placed');
  await expect(placed).toBeVisible();
  const slot = await dax.locator(`[data-zone="obj-${String(ids.old)}"]`).boundingBox();
  const box = await placed.boundingBox();
  expect(Math.abs((box?.x ?? 0) - (slot?.x ?? 0))).toBeLessThan(2);
  expect(Math.abs((box?.y ?? 0) - (slot?.y ?? 0))).toBeLessThan(2);
  // Then the board shows the card in its slot, and the copy is gone.
  await expect(dax.locator(`[data-zone="obj-${String(ids.top)}"]`)).toBeVisible();
  await expect(placed).toHaveCount(0);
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
    dot.evaluate(
      async ({ id, ball }) => {
        const s = window.fourSouls.atTable();
        const game = structuredClone(s.game);
        const rows = game.view.monsters ?? [];
        const top = rows[0]?.top;
        const me = game.view.players.find((p) => p.id === s.lobby.table.you)?.character;
        if (!top || !me) {
          throw new Error('no game');
        }
        game.view.monsters = [...rows, { top: { ...top, id } }];
        const events = [
          { kind: 'expanded', player: -1, amount: 1, text: 'monster' },
          { kind: 'card_revealed', player: -1, object: id, card: top.card, text: 'outside the game', ...(ball ? { source: me.id } : {}) },
        ];
        const centre = (el: Element) => {
          const b = el.getBoundingClientRect();
          return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        };
        const from = centre(document.querySelector(`[data-zone="obj-${String(me.id)}"]`) ?? document.body);
        const seen: { x: number; y: number; opacity: number }[] = [];
        s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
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
  // first slot and the first roll is made. Every effect is recorded.
  await vix.evaluate(() => {
    const w = window as unknown as Window & { effects: string[] };
    const store = w.fourSouls.store;
    w.effects = [];
    let last = 0;
    store.subscribe((s) => {
      if (s.playing && s.playing.key !== last) {
        last = s.playing.key;
        w.effects.push(s.playing.effect.kind);
      }
    });
    const s = store.getState();
    const you = s.lobby.table?.you ?? 0;
    const drawn = structuredClone(s.game);
    const placed = structuredClone(s.game);
    const [first, second] = placed?.view.monsters ?? [];
    const card = second?.top?.card;
    if (!drawn || !placed || !first || !second?.top || !card) {
      throw new Error('no game');
    }
    first.top = { ...second.top, id: 990 };
    // The engine's view shows the drawn card while its slot is picked
    // (19.9); the slot's card is a new object (19.191).
    drawn.view.revealed = { ...second.top, id: 989 };
    s.receive({
      type: 'update',
      data: { ...drawn, step: drawn.step + 1, events: [{ kind: 'card_revealed', player: you, object: 989, card }] },
    });
    const events = [
      { kind: 'card_revealed', player: -1, object: 990, card },
      { kind: 'attack_target', player: you, object: 990, card },
      { kind: 'dice_rolled', player: you, amount: 4, label: { key: 'event.attack_roll' } },
    ];
    s.receive({ type: 'update', data: { ...placed, step: placed.step + 2, events } });
  });
  // The drawn card shows large; in its slot it only flies there.
  await expect(vix.getByTestId('effect-dice')).toBeVisible({ timeout: 8000 });
  // Let the dice settle for the picture.
  await shot(vix, 'deck-attack-once', 300);
  await expect(vix.locator('[data-zone="obj-990"]')).toBeVisible();
  const effects = await vix.evaluate(() => (window as unknown as { effects: string[] }).effects);
  expect(effects).toEqual(['reveal', 'place', 'dice']);
});

test('a deck attack monster does not pop in after it lands (19.6)', async ({ browser }) => {
  const [yara] = await startGame(browser, ['Yara', 'Bram'], { animations: true });
  if (!yara) {
    throw new Error('no pages');
  }
  // Replay the slot pick of a deck attack, as above. When the board
  // draws the card in its slot, record how see-through it is then.
  await yara.evaluate(() => {
    const w = window as unknown as Window & { landed: Promise<number> };
    w.landed = new Promise((resolve) => {
      const seen = new MutationObserver(() => {
        const el = document.querySelector('[data-zone="obj-990"]');
        if (el) {
          seen.disconnect();
          requestAnimationFrame(() => {
            resolve(Number(getComputedStyle(el).opacity));
          });
        }
      });
      seen.observe(document.body, { childList: true, subtree: true });
    });
    const s = w.fourSouls.store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table?.you ?? 0;
    const [first, second] = game?.view.monsters ?? [];
    if (!game || !first || !second?.top) {
      throw new Error('no game');
    }
    first.top = { ...second.top, id: 990 };
    const events = [
      { kind: 'card_revealed', player: -1, object: 990, card: second.top.card },
      { kind: 'attack_target', player: you, object: 990, card: second.top.card },
      { kind: 'dice_rolled', player: you, amount: 4, label: { key: 'event.attack_roll' } },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  const card = yara.locator('[data-zone="obj-990"]');
  await expect(card).toBeVisible({ timeout: 8000 });
  // A pop would be half way now.
  await shot(yara, 'deck-attack-landed', 60);
  // The card that flew there is already whole: no second arrival.
  const opacity = await yara.evaluate(() => (window as unknown as { landed: Promise<number> }).landed);
  expect(opacity).toBe(1);
});

test('a deck attack keeps the drawn monster in view while its slot is picked (19.9)', async ({ browser }) => {
  const [odo] = await startGame(browser, ['Odo', 'Kye'], { animations: true });
  if (!odo) {
    throw new Error('no pages');
  }
  // Replay the draw of a deck attack: the top card is revealed and the
  // attacker is asked for a slot to put it in.
  const { name, slots } = await odo.evaluate(() => {
    const store = window.fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table?.you ?? 0;
    const slots = game?.view.monsters ?? [];
    const card = slots[1]?.top?.card;
    if (!game || !card || slots.some((m) => !m.top)) {
      throw new Error('no game');
    }
    game.view.revealed = { id: 989, card, charged: false };
    game.view.waiting = { kind: 4, player: you, purpose: 2, options: slots.map((m, i) => ({ key: 'ask.slot_card', args: { n: i + 1, card: { card: m.top?.card ?? '' } } })) };
    game.view.options = slots.map((m) => ({ object: m.top?.id ?? 0, player: -1 }));
    game.allowed = slots.map((_, i) => ({ player: you, kind: 4, choice: i }));
    const events = [{ kind: 'card_revealed', player: you, object: 989, card }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
    return { name: s.cards.get(card)?.name ?? card, slots: slots.length };
  });
  // After the large reveal, the card stays face up on the monster deck
  // until the slot is picked. The slot is picked on the table, with no
  // dialog (18.11): the slots glow and the banner says what to do.
  const title = odo.locator('.prompt-title');
  await expect(title).toHaveText(tr('choice.title.monster_slot'), { timeout: 8000 });
  await expect(odo.getByTestId('effect-reveal')).toHaveCount(0);
  // The deck card pops in.
  await shot(odo, 'deck-attack-pick-slot', 400);
  const drawn = odo.locator('[data-zone="deck-monster"] [data-zone="obj-989"]');
  await expect(drawn).toBeVisible();
  await expect(drawn).toHaveAccessibleName(name);
  await expect(odo.locator('.choice')).toHaveCount(0);
  await expect(odo.locator('.prompt-hint')).toHaveText(tr('banner.pick_table'));
  await expect(odo.locator('.board-monsters .card.hl-pick')).toHaveCount(slots);
  // Once it flies into its slot, the deck no longer shows it.
  await odo.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    const [first] = game?.view.monsters ?? [];
    const drawn = game?.view.revealed;
    if (!game || !first || !drawn) {
      throw new Error('no game');
    }
    first.top = { ...drawn, id: 990 };
    delete game.view.revealed;
    game.view.waiting = { kind: 1, player: s.lobby.table?.you ?? 0 };
    game.allowed = [];
    const events = [{ kind: 'card_revealed', player: -1, object: 990, card: drawn.card }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 2, events } });
  });
  await expect(odo.getByTestId('effect-place')).toBeVisible({ timeout: 5000 });
  await expect(odo.locator('[data-zone="obj-989"]')).toHaveCount(0);
  await expect(odo.locator('[data-zone="obj-990"]')).toBeVisible();
  await expect(title).not.toHaveText(tr('choice.title.monster_slot'));
});

// trackCards records, every frame, the box of the large revealed card
// and of a card flying to its place, in window.boxes (15.73). It stops
// when the boxes are read, or after 10 s, so a loop left running never
// slows the rest of the test.
async function trackCards(page: Page): Promise<void> {
  await page.evaluate(() => {
    interface Box {
      x: number;
      y: number;
      w: number;
    }
    const w = window as unknown as { boxes: { reveal: Box[]; place: Box[] }; tracking: boolean };
    w.boxes = { reveal: [], place: [] };
    w.tracking = true;
    const end = performance.now() + 10_000;
    const box = (sel: string): Box | null => {
      const el = document.querySelector(sel);
      if (!el) {
        return null;
      }
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
    };
    const frame = () => {
      const reveal = box('[data-testid="effect-reveal"] .card');
      const place = box('[data-testid="effect-place"] .effect-fly');
      if (reveal) {
        w.boxes.reveal.push(reveal);
      }
      if (place) {
        w.boxes.place.push(place);
      }
      if (w.tracking && performance.now() < end) {
        requestAnimationFrame(frame);
      }
    };
    requestAnimationFrame(frame);
  });
}

interface Boxes {
  reveal: { x: number; y: number; w: number }[];
  place: { x: number; y: number; w: number }[];
}

function boxes(page: Page): Promise<Boxes> {
  return page.evaluate(() => {
    const w = window as unknown as { boxes: Boxes; tracking: boolean };
    w.tracking = false;
    return w.boxes;
  });
}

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
  await trackCards(lia);
  // Replay a slot refill: a new monster is revealed into the first slot.
  await lia.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    const [first, second] = game?.view.monsters ?? [];
    if (!game || !first || !second?.top) {
      throw new Error('no game');
    }
    first.top = { ...second.top, id: 990 };
    const events = [{ kind: 'card_revealed', player: -1, object: 990, card: second.top.card }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  await expect(lia.getByTestId('effect-reveal')).toBeVisible();
  await shot(lia, 'reveal-from-deck');
  await shot(lia, 'reveal-held', 700);
  await expect(lia.getByTestId('effect-place')).toBeVisible({ timeout: 5000 });
  await shot(lia, 'reveal-to-slot');
  await expect(lia.locator('[data-zone="obj-990"]')).toBeVisible();
  // The reveal starts small on the deck; the flight starts large in
  // the middle of the window.
  const { reveal, place } = await boxes(lia);
  const start = reveal[0];
  const flight = place[0];
  if (!start || !flight) {
    throw new Error('no boxes');
  }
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
  // (prev: its covered object) and is the slot's new top. Every effect
  // is recorded.
  await ari.evaluate(() => {
    const w = window as unknown as Window & { effects: string[] };
    const store = w.fourSouls.store;
    w.effects = [];
    let last = 0;
    store.subscribe((s) => {
      if (s.playing && s.playing.key !== last) {
        last = s.playing.key;
        w.effects.push(s.playing.effect.kind);
      }
    });
    const s = store.getState();
    const game = structuredClone(s.game);
    const [first, second] = game?.view.monsters ?? [];
    const old = first?.top;
    if (!game || !first || !old || !second?.top) {
      throw new Error('no game');
    }
    first.top = { ...second.top, id: 990 };
    const events = [
      { kind: 'died', player: -1, object: 999, card: old.card, prev: old.id },
      { kind: 'card_revealed', player: -1, object: 990, prev: 989, card: second.top.card },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  await expect(ari.getByTestId('skull')).toBeVisible();
  const card = ari.locator('[data-zone="obj-990"]');
  await expect(card).toBeVisible({ timeout: 5000 });
  // It pops in place.
  await shot(ari, 'uncover-in-place', 150);
  await expect(ari.locator('.effects-trail > *')).toHaveCount(0);
  const effects = await ari.evaluate(() => (window as unknown as { effects: string[] }).effects);
  expect(effects).toEqual(['deaths']);
});

// trackFlight records, every frame, the centre of a card flying to a
// zone in window.flight, and every effect played in window.effects
// (19.73). It stops when read, or after 10 s.
async function trackFlight(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as Window & {
      effects: string[];
      flight: { x: number; y: number }[];
      tracking: boolean;
    };
    w.effects = [];
    w.flight = [];
    w.tracking = true;
    let last = 0;
    w.fourSouls.store.subscribe((s) => {
      if (s.playing && s.playing.key !== last) {
        last = s.playing.key;
        w.effects.push(s.playing.effect.kind);
      }
    });
    const end = performance.now() + 10_000;
    const frame = () => {
      const el = document.querySelector('[data-testid="effect-fly"] .effect-fly');
      if (el) {
        const r = el.getBoundingClientRect();
        w.flight.push({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }
      if (w.tracking && performance.now() < end) {
        requestAnimationFrame(frame);
      }
    };
    requestAnimationFrame(frame);
  });
}

// flown waits until trackFlight saw the last of these effects play and
// end. From outside a flight of 0.45 s can fall between two looks (19.318).
async function flown(page: Page, effects: string[]): Promise<void> {
  await expect.poll(() => page.evaluate(() => (window as unknown as { effects: string[] }).effects), { timeout: 10_000 }).toEqual(effects);
  await expect(page.locator('.effects-trail > *')).toHaveCount(0);
  await expect(page.getByTestId('effect-fly')).toHaveCount(0);
}

function flight(page: Page): Promise<{ effects: string[]; flight: { x: number; y: number }[] }> {
  return page.evaluate(() => {
    const w = window as unknown as { effects: string[]; flight: { x: number; y: number }[]; tracking: boolean };
    w.tracking = false;
    return { effects: w.effects, flight: w.flight };
  });
}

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
  await trackFlight(ari);
  // Replay a monster's death with no soul: it dies in the first slot
  // (held object 999) and goes to the monster discard (prev: 999).
  await ari.evaluate(() => {
    const s = window.fourSouls.inGame();
    const game = structuredClone(s.game);
    const first = game?.view.monsters?.[0];
    const old = first?.top;
    if (!game || !first || !old) {
      throw new Error('no game');
    }
    delete first.top;
    game.view.discards[2] = { ...old, id: 998 };
    const events = [
      { kind: 'died', player: -1, object: 999, card: old.card, prev: old.id },
      { kind: 'discarded', player: -1, object: 998, card: old.card, prev: 999 },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  await expect(ari.getByTestId('skull')).toBeVisible();
  await shot(ari, 'death-skull');
  // The skull first, then the card flies from its slot to the discard.
  await flown(ari, ['deaths', 'fly']);
  await shot(ari, 'death-in-discard');
  const f = await flight(ari);
  expect(near(f.flight[0], slot)).toBe(true);
  expect(near(f.flight.at(-1), discard)).toBe(true);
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
  // the player from. It says how see-through the curse is as it lands.
  const gain = (to: number, id: number, from?: number) =>
    ari.evaluate(([to, id, from]) => {
      const w = window as unknown as { landed: Promise<number> };
      const sel = `[data-zone="player-${String(to)}"] [data-zone="obj-${String(id)}"]`;
      w.landed = new Promise((resolve) => {
        const seen = new MutationObserver(() => {
          const el = document.querySelector(sel);
          if (el) {
            seen.disconnect();
            requestAnimationFrame(() => {
              resolve(Number(getComputedStyle(el).opacity));
            });
          }
        });
        seen.observe(document.body, { childList: true, subtree: true });
      });
      const s = window.fourSouls.inGame();
      const game = structuredClone(s.game);
      const first = game.view.monsters?.[0];
      if (!first?.top && from === undefined) {
        throw new Error('no monster');
      }
      const curse = { id, card: 'curse_of_loss', role: 6, charged: false };
      if (first && from === undefined) {
        // The table before: the curse waits in the slot for its player.
        first.top = { id: 1930, card: curse.card, role: 6, charged: false };
        s.receive({ type: 'update', data: { ...structuredClone(game), step: game.step + 1, events: [] } });
        delete first.top;
      }
      for (const p of game.view.players) {
        p.in_play = (p.in_play ?? []).filter((c) => c.id !== id);
        if (p.id === to) {
          p.in_play.push(curse);
        }
      }
      const events = [{ kind: 'cursed', player: to, object: id, card: curse.card, ...(from === undefined ? {} : { by: from + 1 }) }];
      s.receive({ type: 'update', data: { ...game, step: game.step + 2, events } });
    }, [to, id, from] as const);
  const landed = () => ari.evaluate(() => (window as unknown as { landed: Promise<number> }).landed);

  await trackFlight(ari);
  await gain(seats.you, 1931);
  await expect(ari.getByTestId('effect-fly')).toBeVisible();
  // The slot shows empty while the curse flies.
  await expect(ari.locator('[data-zone="obj-1930"]')).toHaveCount(0);
  await shot(ari, 'curse-flies', 150);
  expect(await landed()).toBe(1); // it flew in: no second arrival (19.6)
  const f = await flight(ari);
  expect(f.effects).toEqual(['fly']);
  expect(near(f.flight[0], slot)).toBe(true);
  expect(near(f.flight.at(-1), bottom)).toBe(true);

  const held = await centre(ari, '[data-zone="obj-1931"]');
  await trackFlight(ari);
  await gain(seats.other, 1931, seats.you);
  expect(await landed()).toBe(1);
  const passed = await flight(ari);
  expect(near(passed.flight[0], held)).toBe(true);
  expect(near(passed.flight.at(-1), top)).toBe(true);
});

test('a dead soul monster flies from its slot to its player after a reward roll (19.73)', async ({ browser }) => {
  const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
  if (!ari) {
    throw new Error('no pages');
  }
  const slot = await centre(ari, '[data-zone="monster-slot-0"]');
  const seat = await ari.evaluate(() => window.fourSouls.store.getState().game?.view.players[0]?.id ?? 0);
  const player = await centre(ari, `[data-zone="player-${String(seat)}"]`);
  await trackFlight(ari);
  // Replay a death (held object 999), a reward roll, then the soul the
  // player gains from it (prev: 999), each in its own update.
  await ari.evaluate((p) => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    const first = game?.view.monsters?.[0];
    const old = first?.top;
    if (!game || !first || !old) {
      throw new Error('no game');
    }
    delete first.top;
    const died = [{ kind: 'died', player: -1, object: 999, card: old.card, prev: old.id }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: died } });
    const roll = [{ kind: 'dice_rolled', player: p, amount: 4, label: { key: 'event.reward_roll' } }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 2, events: roll } });
    const soul = [{ kind: 'gained_soul', player: p, object: 997, card: old.card, prev: 999 }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 3, events: soul } });
  }, seat);
  await expect(ari.getByTestId('skull')).toBeVisible();
  await flown(ari, ['deaths', 'dice', 'fly']);
  const f = await flight(ari);
  expect(near(f.flight[0], slot)).toBe(true);
  expect(near(f.flight.at(-1), player)).toBe(true);
});

test('a revealed card that stays in its deck shrinks back onto it (15.73)', async ({ browser }) => {
  const [noa] = await startGame(browser, ['Noa', 'Pim'], { animations: true });
  if (!noa) {
    throw new Error('no pages');
  }
  const deck = await centre(noa, '[data-zone="deck-monster"]');
  await trackCards(noa);
  // Replay a reveal of the deck's top card that leaves it there.
  await noa.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    const card = game?.view.monsters?.[1]?.top?.card;
    if (!game || !card) {
      throw new Error('no game');
    }
    const events = [{ kind: 'card_revealed', player: -1, object: 991, card, text: 'monster deck' }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  await expect(noa.getByTestId('effect-reveal')).toBeVisible();
  await shot(noa, 'reveal-back-to-deck', 1250);
  await expect(noa.getByTestId('effect-reveal')).toHaveCount(0, { timeout: 5000 });
  const { reveal } = await boxes(noa);
  const end = reveal.at(-1);
  if (!end) {
    throw new Error('no boxes');
  }
  expect(Math.abs(end.x - deck.x)).toBeLessThan(30);
  expect(Math.abs(end.y - deck.y)).toBeLessThan(30);
  expect(end.w).toBeLessThan(160);
});

// trackBoxes records, every frame, the box of the first element each
// selector finds, in window.tracked (15.74). It stops as trackCards does.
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
  await page.evaluate(
    ({ mine, played, cents }) => {
      const s = window.fourSouls.atTable();
      const game = structuredClone(s.game);
      const you = s.lobby.table?.you ?? 0;
      const other = game?.view.players.find((p) => p.id !== you)?.id ?? 1;
      const card = game?.view.players.find((p) => p.id === you)?.hand?.[0]?.card;
      if (!game || !card) {
        throw new Error('no game');
      }
      const controller = mine ? you : other;
      const none = { card: '', index: 0 };
      game.view.stack = [{ id: 50, kind: 0, controller, source: 700, card, target: { player: -1 }, ability: none, roll_for: none }];
      const events = played ? [{ kind: 'loot_played', player: controller, object: 700, card }] : [];
      s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
      // cents: the next update comes at once; the controller gains 1¢ (20.9).
      if (cents) {
        s.receive({ type: 'update', data: { ...game, step: game.step + 2, events: [{ kind: 'gained_cents', player: controller, amount: 1 }] } });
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
  await expect(ula.getByTestId('played-pop')).toBeVisible();
  await shot(ula, 'played-from-hand');
  await shot(ula, 'played-to-stack', 1250);
  await expect(ula.locator('[data-zone="played-700"]')).toBeVisible({ timeout: 5000 });
  await shot(ula, 'played-under-stack');
  // It stays large a while after the view is drawn, then leaves (20.9).
  await expect(ula.getByTestId('played-pop')).toHaveCount(0, { timeout: 8000 });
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
    // Times, in ms of the page's clock, at which the big card and the
    // next update's popup first show, and if the big card shows then.
    await cid.evaluate(() => {
      const w = window as unknown as { seen: { pop?: number; popup?: number; popWithPopup?: boolean } };
      w.seen = {};
      const look = () => {
        const pop = document.querySelector('[data-testid="played-pop"]');
        if (pop && w.seen.pop === undefined) {
          w.seen.pop = performance.now();
        }
        if (document.querySelector('[data-testid="effect-popup"]') && w.seen.popup === undefined) {
          w.seen.popup = performance.now();
          w.seen.popWithPopup = pop !== null;
        }
      };
      new MutationObserver(look).observe(document.body, { childList: true, subtree: true });
    });
    // The play, and at once the next update: its controller gains 1¢.
    await putLoot(cid, mine, true, true);
    await expect(cid.getByTestId('effect-popup')).toBeVisible({ timeout: 5000 });
    if (!mine) {
      await shot(cid, 'played-stays');
    }
    await expect(cid.locator('[data-zone="stack-src-700"]')).toBeVisible();
    const seen = await cid.evaluate(() => (window as unknown as { seen: { pop?: number; popup?: number; popWithPopup?: boolean } }).seen);
    if (mine) {
      expect(seen.pop).toBeUndefined();
      return;
    }
    // The popup waits about the big card's wait, and plays under it.
    if (seen.pop === undefined || seen.popup === undefined) {
      throw new Error('no big card or popup');
    }
    expect(seen.popup - seen.pop).toBeGreaterThan(feel.played.wait * 1000 - 100);
    expect(seen.popWithPopup).toBe(true);
    await expect(cid.getByTestId('played-pop')).toHaveCount(0, { timeout: 8000 });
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
    await trackBoxes(wes, {
      fly: '[data-testid="effect-fly"] .effect-fly .card',
      played: '[data-zone="played-700"]',
      row: '[data-zone="stack-src-700"]',
    });
    // The loot resolves: it leaves the stack for the loot discard, then
    // its effect plays (19.41).
    await wes.evaluate(() => {
      const s = window.fourSouls.inGame();
      const game = structuredClone(s.game);
      const item = game?.view.stack?.[0];
      if (!game || !item) {
        throw new Error('no game');
      }
      game.view.stack = [];
      const events = [
        { kind: 'discarded', player: item.controller, object: 900, prev: 700, card: item.card, text: 'stack' },
        { kind: 'gained_cents', player: item.controller, amount: 1 },
      ];
      s.receive({ type: 'update', data: { ...game, step: game.step + 2, events } });
    });
    // The fly lasts 0.45 s: a poll on a busy machine can miss it, so the
    // test waits for the box trackBoxes took when it joined (19.43).
    await expect
      .poll(() => wes.evaluate(() => (window as unknown as { tracked: { fly: unknown[] } }).tracked.fly.length))
      .toBeGreaterThan(0);
    await shot(wes, mine ? 'discard-from-stack-row' : 'discard-from-played');
    await expect(wes.getByText('+1¢')).toBeVisible({ timeout: 5000 });
    await shot(wes, mine ? 'discard-then-popup-row' : 'discard-then-popup-played');
    await expect(wes.locator('[data-zone="stack-src-700"]')).toHaveCount(0, { timeout: 5000 });
    const boxes = await tracked(wes);
    const first = boxes.fly?.[0];
    if (!first) {
      throw new Error('no boxes');
    }
    expect(Math.abs(first.x - start.x)).toBeLessThan(30);
    expect(Math.abs(first.y - start.y)).toBeLessThan(30);
    if (!mine) {
      // The large card hides while its copy flies, so it is seen once.
      expect(boxes.played?.some((b) => b.hidden)).toBe(true);
    }
    // Once hidden, the card never shows on the stack again (19.41).
    for (const list of mine ? [boxes.row ?? []] : [boxes.played ?? [], boxes.row ?? []]) {
      const hid = list.findIndex((b) => b.hidden);
      expect(hid).toBeGreaterThanOrEqual(0);
      expect(list.slice(hid).every((b) => b.hidden)).toBe(true);
    }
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
  // The viewer steals 2¢ from the other player.
  await yan.evaluate((ids) => {
    const s = window.fourSouls.inGame();
    const game = structuredClone(s.game);
    const events = [{ kind: 'stole', player: ids.you, amount: 2, text: String(ids.other) }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  }, ids);
  await expect(yan.locator('.effects .effect-popup').first()).toBeVisible();
  await shot(yan, 'steal-coin', 150);
  await expect(yan.getByText(tr('effect.stolen', { n: 2 }))).toBeVisible();
  await shot(yan, 'steal-landed');
  await expect(yan.locator('.effects .effect-popup')).toHaveCount(0, { timeout: 5000 });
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
  const other = await yan.evaluate(() => {
    const s = window.fourSouls.inGame();
    const game = structuredClone(s.game);
    const other = s.lobby.table?.you === 0 ? 1 : 0;
    const events = [
      { kind: 'lost_cents', player: s.lobby.table?.you ?? 0, amount: 0 },
      { kind: 'lost_cents', player: other, amount: 3 },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
    return other;
  });
  const popup = yan.locator('.effects .effect-popup');
  await expect(popup).toHaveText('−3¢');
  await expect(popup).toHaveClass(/effect-bad/);
  // It rises from the middle of the player who lost them (zoneCenter).
  const at = await popup.evaluate((el) => ({ x: Number.parseFloat(el.style.left), y: Number.parseFloat(el.style.top) }));
  const panel = await centre(yan, `[data-zone="player-${String(other)}"]`);
  expect(Math.abs(at.x - panel.x)).toBeLessThan(2);
  expect(Math.abs(at.y - panel.y)).toBeLessThan(2);
  await shot(yan, 'lost-cents');
  await expect(yan.locator('.effects')).toHaveCount(0);
});

test('a changed roll turns from its old value, hit by the card that changed it (15.76)', async ({ browser }) => {
  const [abe] = await startGame(browser, ['Abe', 'Bea'], { animations: true });
  if (!abe) {
    throw new Error('no pages');
  }
  // A roll of 3 by the viewer is on the stack.
  const ids = await abe.evaluate(() => {
    const s = window.fourSouls.atTable();
    const game = structuredClone(s.game);
    const you = s.lobby.table?.you ?? 0;
    const character = game?.view.players.find((p) => p.id === you)?.character.id;
    if (!game || character === undefined) {
      throw new Error('no game');
    }
    const none = { card: '', index: 0 };
    game.view.stack = [{ id: 60, kind: 3, controller: you, source: 0, roll: 3, target: { player: you }, ability: none, roll_for: none }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
    return { you, character };
  });
  const from = await centre(abe, `[data-zone="obj-${String(ids.character)}"]`);
  await trackBoxes(abe, { shot: '[data-testid="roll-shot"]', die: '[data-testid="changed-die"]' });
  // The viewer's character changes it to 5.
  await abe.evaluate((ids) => {
    const s = window.fourSouls.inGame();
    const game = structuredClone(s.game);
    const events = [{ kind: 'roll_changed', player: ids.you, amount: 5, stack_id: 60, source: ids.character }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 2, events } });
  }, ids);
  await expect(abe.locator('.effects')).toBeVisible();
  await shot(abe, 'roll-change-start');
  const die = abe.getByTestId('changed-die');
  await expect(die).toHaveAttribute('data-face', /[35]/);
  await expect(abe.getByText(tr('effect.roll_changed', { player: 'Abe', old: 3, n: 5 }))).toBeVisible();
  await expect(abe.getByTestId('roll-shot')).toBeVisible();
  await shot(abe, 'roll-change-shot');
  await expect(die).toHaveAttribute('data-face', '5');
  await shot(abe, 'roll-change-turned');
  await expect(die).toHaveCount(0, { timeout: 5000 });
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
  await trackBoxes(cy, { shot: '[data-testid="shot"]' });
  // A resolved Bomb (object 999, gone) deals 1 damage to a monster.
  await cy.evaluate((ids) => {
    const s = window.fourSouls.inGame();
    const game = structuredClone(s.game);
    const events = [{ kind: 'damaged', player: -1, object: ids.monster, amount: 1, source: 999, by: ids.you + 1 }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  }, ids);
  // The picture shows the shot in flight, paused a third of the way;
  // the client before 15.77 sent none.
  const flying = await cy
    .getByTestId('shot')
    .waitFor({ timeout: 1000 })
    .then(() => true)
    .catch(() => false);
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
  if (flying) {
    await pause(true);
  }
  await shot(cy, 'damage-start');
  if (flying) {
    await pause(false);
  }
  await expect(cy.getByTestId('burst')).toBeVisible();
  await shot(cy, 'damage-from-player');
  const { shot: path } = await tracked(cy);
  const first = path?.[0];
  if (!first) {
    throw new Error('no shot');
  }
  expect(Math.abs(first.x - from.x)).toBeLessThan(30);
  expect(Math.abs(first.y - from.y)).toBeLessThan(30);
});

test('each looted card makes its sound, from the deck or the discard (18.7)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  // Replay the view with two cards from the loot deck and one from the
  // loot discard.
  await ola.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    if (!game) {
      throw new Error('no game');
    }
    const you = s.lobby.table?.you ?? 0;
    const events = [
      { kind: 'looted', player: you, object: 1001 },
      { kind: 'looted', player: you, object: 1002 },
      { kind: 'looted', player: you, object: 1003, text: 'from the discard' },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  await expect(ola.getByTestId('effect-draw')).toBeAttached();
  await expect(ola.locator('.effects')).toHaveCount(0, { timeout: 10_000 });
  // One deal per card, the one from the discard too; each lands with a
  // sound of its own, one of three (20.7).
  const deal = ['/cardimg/assets/sounds/loot-draw.mp3', '/cardimg/assets/sounds/loot-land.mp3'];
  expect((await played(ola)).map((p) => p.replace(/-\d\.mp3$/, '.mp3'))).toEqual([...deal, ...deal, ...deal]);
});

// trackDraws records, every frame, how many drawn cards show at once,
// each draw's largest width and whether it is the viewer's, and if a
// hand card ever waited to land (20.7). It stops when read, or after 15 s.
async function trackDraws(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { draws: { most: number; widths: number[]; own: string[]; landing: boolean }; trackingDraws: boolean };
    w.draws = { most: 0, widths: [], own: [], landing: false };
    w.trackingDraws = true;
    let last: Element | undefined;
    const end = performance.now() + 15_000;
    const frame = () => {
      const all = document.querySelectorAll('[data-testid="drawn-card"]');
      w.draws.most = Math.max(w.draws.most, all.length);
      const el = all[0];
      if (el && el !== last) {
        w.draws.widths.push(0);
        w.draws.own.push(el.getAttribute('data-own') ?? '');
      }
      last = el;
      if (el) {
        const i = w.draws.widths.length - 1;
        w.draws.widths[i] = Math.max(w.draws.widths[i] ?? 0, el.getBoundingClientRect().width);
      }
      if (document.querySelector('.hand-card.landing')) {
        w.draws.landing = true;
      }
      if (w.trackingDraws && performance.now() < end) {
        requestAnimationFrame(frame);
      }
    };
    requestAnimationFrame(frame);
  });
}

function draws(page: Page): Promise<{ most: number; widths: number[]; own: string[]; landing: boolean }> {
  return page.evaluate(() => {
    const w = window as unknown as { draws: { most: number; widths: number[]; own: string[]; landing: boolean }; trackingDraws: boolean };
    w.trackingDraws = false;
    return w.draws;
  });
}

// loot replays the view with cards looted by player, each also put in
// the viewer's hand when they are the viewer's own (20.7).
async function loot(page: Page, other: boolean, cards: string[], discard = false): Promise<void> {
  await page.evaluate(
    ({ other, cards, discard }) => {
      const s = window.fourSouls.store.getState();
      const game = structuredClone(s.game);
      const you = s.lobby.table?.you ?? 0;
      const who = game?.view.players.find((p) => (other ? p.id !== you : p.id === you));
      if (!game || !who) {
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
      s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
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
  await trackDraws(ola);
  await loot(ola, false, ['a_penny', 'a_dime', 'a_nickel']);
  await expect(ola.getByTestId('drawn-card')).toBeAttached();
  // Near the end of its first leg the card is face up at the show spot.
  await shot(ola, 'loot-draw-show', 800);
  await expect(ola.locator('.effects')).toHaveCount(0, { timeout: 10_000 });
  await expect(ola.locator('.hand-card.landing')).toHaveCount(0);
  await shot(ola, 'loot-draw-hand');
  const d = await draws(ola);
  // Three draws, each its own card in the air, each shown large.
  expect(d.most).toBe(1);
  expect(d.own).toEqual(['true', 'true', 'true']);
  for (const width of d.widths) {
    expect(width).toBeGreaterThan(150);
  }
  // Their hand cards waited a moment before they took the pointer.
  expect(d.landing).toBe(true);
  const deal = ['/cardimg/assets/sounds/loot-draw.mp3', '/cardimg/assets/sounds/loot-land.mp3'];
  expect((await played(ola)).map((p) => p.replace(/-\d\.mp3$/, '.mp3'))).toEqual([...deal, ...deal, ...deal]);
});

test('another player\'s draw flies back up to their hand, with no show spot (20.7)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  await trackDraws(ola);
  await loot(ola, true, ['', '']);
  await expect(ola.getByTestId('drawn-card')).toBeAttached();
  await shot(ola, 'loot-draw-other', 300);
  await expect(ola.locator('.effects')).toHaveCount(0, { timeout: 10_000 });
  const d = await draws(ola);
  expect(d.most).toBe(1);
  expect(d.own).toEqual(['false', 'false']);
  // A table card's size all the way: never shown large.
  for (const width of d.widths) {
    expect(width).toBeLessThan(120);
  }
  expect((await played(ola)).map((p) => p.replace(/-\d\.mp3$/, '.mp3'))).toEqual(Array(2).fill('/cardimg/assets/sounds/loot-draw-other.mp3'));
});

test('another player\'s draw from the loot discard shows its face (20.16)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await trackDraws(ola);
  await loot(ola, true, ['a_penny'], true);
  const drawn = ola.getByTestId('drawn-card');
  await expect(drawn).toBeAttached();
  // The face is there and the card stays face up: no back shows.
  await expect(drawn.locator('.effect-draw-face:not(.effect-draw-back)')).toHaveCount(1);
  await shot(ola, 'loot-draw-other-discard', 300);
  await expect(ola.locator('.effects')).toHaveCount(0, { timeout: 10_000 });
  const d = await draws(ola);
  expect(d.own).toEqual(['false']);
  for (const width of d.widths) {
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
  // Replay the view with a monster's death and the player's death.
  await ola.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    const top = game?.view.monsters?.find((m) => m.top?.stats)?.top;
    if (!game || !top) {
      throw new Error('no game');
    }
    const you = s.lobby.table?.you ?? 0;
    const events = [
      { kind: 'died', player: -1, object: 999, card: top.card, prev: top.id },
      { kind: 'died', player: you },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  await expect(ola.getByTestId('skull')).toHaveCount(2);
  await expect(ola.locator('.effects')).toHaveCount(0);
  expect(await played(ola)).toEqual(['/cardimg/assets/sounds/player-died.mp3']);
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
  // Replay the view with both players' deaths, a cents popup between
  // them, so each has its own skull effect.
  await ola.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    if (!game) {
      throw new Error('no game');
    }
    const events = [
      { kind: 'died', player: 0 },
      { kind: 'gained_cents', player: 0, amount: 1 },
      { kind: 'died', player: 1 },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  await expect.poll(() => shakes(ola)).toEqual(['table-shake', 'table-shake']);
  await expect(ola.getByTestId('skull').last()).toBeVisible();
  await shot(ola, 'deaths-one-sound');
  await expect(ola.locator('.effects')).toHaveCount(0);
  // One sound for both; each skull still shakes the table.
  expect(await played(ola)).toEqual(['/cardimg/assets/sounds/player-died.mp3']);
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
  // each later one brings cents. Every effect played is recorded.
  await ola.evaluate(() => {
    const w = window as unknown as Window & { effects: string[] };
    const store = w.fourSouls.store;
    w.effects = [];
    let last = 0;
    store.subscribe((s) => {
      if (s.playing && s.playing.key !== last) {
        last = s.playing.key;
        w.effects.push(s.playing.effect.kind);
      }
    });
    const s = store.getState();
    const game = structuredClone(s.game);
    if (!game) {
      throw new Error('no game');
    }
    const you = s.lobby.table?.you ?? 0;
    const cents = { kind: 'gained_cents', player: you, amount: 1 };
    for (let n = 1; n <= 12; n++) {
      const events = n === 1 ? [] : n === 2 ? [cents, { kind: 'died', player: you }] : [cents];
      s.receive({ type: 'update', data: { ...game, step: game.step + n, events } });
    }
  });
  await expect(ola.getByTestId('skull')).toBeVisible();
  // The skull pops.
  await shot(ola, 'catch-up-death', 150);
  await expect(ola.locator('.effects')).toHaveCount(0, { timeout: 10_000 });
  // The death played first: the cents before it were dropped, and so
  // were those of the updates after it while 3 or more still waited.
  // The last three updates play their cents (feel.catchUp.dropMinor).
  const effects = await ola.evaluate(() => (window as unknown as { effects: string[] }).effects);
  expect(effects).toEqual(['deaths', 'popup', 'popup', 'popup']);
  expect(await played(ola)).toEqual(['/cardimg/assets/sounds/player-died.mp3']);
});

test('every gained soul sounds: a dead one, a bonus soul from the board, the Lost Soul (18.13, 18.14)', async ({ browser }) => {
  const [ari] = await startGame(browser, ['Ari', 'Bex'], { animations: true });
  if (!ari) {
    throw new Error('no pages');
  }
  await listenSounds(ari);
  // Show a bonus soul card on the board first, then replay a monster's
  // death, the soul it gives its player (prev: 999), the bonus soul
  // leaving the board, and the Lost Soul becoming a soul.
  await ari.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    if (!game || !game.view.monsters?.[0]?.top) {
      throw new Error('no game');
    }
    const shown = structuredClone(game);
    shown.view.bonus_souls = [{ id: 996, card: 'bonus_soul', charged: false }];
    s.receive({ type: 'update', data: { ...shown, step: game.step + 1, events: [] } });
    const first = game.view.monsters?.[0];
    const old = first?.top;
    if (!first || !old) {
      throw new Error('no game');
    }
    delete first.top;
    const you = s.lobby.table?.you ?? 0;
    const events = [
      { kind: 'died', player: -1, object: 999, card: old.card, prev: old.id },
      { kind: 'gained_soul', player: you, object: 997, card: old.card, prev: 999 },
      { kind: 'gained_soul', player: you, object: 995, card: 'bonus_soul', text: 'bonus soul' },
      { kind: 'gained_soul', player: you, object: 994, card: 'lost_soul' },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 2, events } });
  });
  await expect(ari.getByTestId('effect-fly')).toBeAttached();
  await expect(ari.locator('.effects')).toHaveCount(0);
  expect(await played(ari)).toEqual([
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
    await ari.evaluate(() => {
      const s = window.fourSouls.store.getState();
      const you = s.lobby.table?.you ?? 0;
      const game = structuredClone(s.game);
      const before = game?.view.players.find((p) => p.id === you);
      if (!game || !before) {
        throw new Error('no game');
      }
      // The table before: a starting item of its own object.
      const item = { ...before.character, id: 1901, card: 'the_d6', role: 1 };
      before.in_play = [item];
      s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
      const after = structuredClone(game);
      const me = after.view.players.find((p) => p.id === you);
      if (!me) {
        throw new Error('no player');
      }
      const old = me.character;
      me.character = { ...old, id: 1902, card: 'samson' };
      me.in_play = [];
      const events = [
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
      // The item's own pop-in ends first.
      window.setTimeout(() => {
        requestAnimationFrame(frame);
        s.receive({ type: 'update', data: { ...after, step: game.step + 2, events } });
      }, 600);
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

// watchGone records every frame in window.gone, and the kinds of the
// effects in window.effects, until one of the cards leaves the table.
async function watchGone(page: Page, cards: number[]): Promise<void> {
  await page.evaluate((cards) => {
    const w = window as unknown as Window & { gone: Gone[]; effects: string[] };
    w.gone = [];
    w.effects = [];
    w.fourSouls.store.subscribe((s, old) => {
      if (s.playing && s.playing.key !== old.playing?.key) {
        w.effects.push(s.playing.effect.kind);
      }
    });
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
async function flights(page: Page): Promise<{ effects: string[]; flights: Gone[][] }> {
  const { effects, gone } = await page.evaluate(() => {
    const w = window as unknown as { gone: Gone[]; effects: string[] };
    return { effects: w.effects, gone: w.gone };
  });
  const keys = [...new Set(gone.map((g) => g.key))];
  return { effects, flights: keys.map((k) => gone.filter((g) => g.key === k)) };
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
    const shop = await ari.evaluate(() => {
      const s = window.fourSouls.inGame();
      const you = s.lobby.table?.you ?? 0;
      const game = structuredClone(s.game);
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
      s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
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
    await ari.evaluate(() => {
      const s = window.fourSouls.inGame();
      const you = s.lobby.table?.you ?? 0;
      const after = structuredClone(s.game);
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
      s.receive({ type: 'update', data: { ...after, step: after.step + 1, events } });
    });
    await expect(ari.getByTestId('effect-fly')).toBeVisible();
    await shot(ari, `destroyed-flies${calm ? '-calm' : ''}`, 200);
    await expect(ari.locator('[data-zone="obj-1914"]')).toHaveCount(0, { timeout: 15_000 });
    const got = await flights(ari);
    expect(got.effects).toEqual(['fly', 'fly', 'fly', 'fly', 'leave']);
    expect(got.flights).toHaveLength(4);
    got.flights.forEach((f, i) => {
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
    await ari.evaluate(() => {
      const s = window.fourSouls.inGame();
      const game = structuredClone(s.game);
      const me = game.view.players.find((p) => p.id === s.lobby.table?.you);
      if (!me) {
        throw new Error('no player');
      }
      me.in_play = [{ id: 1911, card: 'punching_bag', role: 2, charged: true }];
      s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
    });
    await arrived(ari, 1911);
    const you = await ari.evaluate(() => window.fourSouls.atTable().lobby.table.you);
    const item = await centre(ari, '[data-zone="obj-1911"]');
    const to = await centre(ari, '[data-zone="discard-treasure"]');
    await watchGone(ari, [1911]);
    await ari.evaluate(([you, later]) => {
      const s = window.fourSouls.inGame();
      const held = structuredClone(s.game);
      for (const p of held.view.players) {
        p.in_play = [];
      }
      const after = structuredClone(held);
      after.view.discards[0] = { id: 1921, card: 'punching_bag', charged: false };
      const died = [
        { kind: 'object_died', player: -1, object: 1920, card: 'punching_bag', prev: 1911, text: 'item' },
        { kind: 'destroyed', player: you, object: 1920, card: 'punching_bag', prev: 1911 },
      ];
      const reward = [{ kind: 'gained_cents', player: you, amount: 5 }];
      const discarded = [{ kind: 'discarded', player: -1, object: 1921, card: 'punching_bag', prev: 1920 }];
      if (later) {
        s.receive({ type: 'update', data: { ...held, step: held.step + 1, events: died } });
        s.receive({ type: 'update', data: { ...held, step: held.step + 2, events: reward } });
        s.receive({ type: 'update', data: { ...after, step: held.step + 3, events: discarded } });
      } else {
        s.receive({ type: 'update', data: { ...after, step: held.step + 1, events: [...died, ...reward, ...discarded] } });
      }
    }, [you, later] as const);
    await expect(ari.locator('[data-zone="discard-treasure"] [data-zone="obj-1921"]')).toBeVisible();
    const got = await flights(ari);
    expect(got.effects).toEqual(['popup', 'fly']);
    expect(got.flights).toHaveLength(1);
    // A later flight starts at the player's area, as it is without the item.
    const area = await centre(ari, `[data-zone="player-${String(you)}"]`);
    expect(near(got.flights[0]?.[0], later ? area : item)).toBe(true);
    expect(near(got.flights[0]?.at(-1), to)).toBe(true);
    expect(got.flights[0]?.every((g) => g.shows.length === 0)).toBe(true);
  });
}

test('each gained treasure flies in with its sound; a trinket and a starting item do not (18.9)', async ({ browser }) => {
  const [ola] = await startGame(browser, ['Ola', 'Pim'], { animations: true });
  if (!ola) {
    throw new Error('no pages');
  }
  await listenSounds(ola);
  // Replay the view with a shop buy, a treasure from the deck, and the
  // silent gains: a starting item and a trinket.
  await ola.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const game = structuredClone(s.game);
    const [bought, other] = (game?.view.shop ?? []).map((slot) => slot.top?.card);
    if (!game || !bought || !other) {
      throw new Error('no game');
    }
    const you = s.lobby.table?.you ?? 0;
    const events = [
      { kind: 'purchased', player: you, object: 1001, card: bought },
      { kind: 'gained_treasure', player: you, object: 1002, card: other },
      { kind: 'gained_treasure', player: you, object: 1003, card: other, text: 'starting item' },
      { kind: 'gained_item', player: you, object: 1004, card: other },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events } });
  });
  await expect(ola.getByTestId('effect-fly')).toBeAttached();
  await expect(ola.locator('.effects')).toHaveCount(0);
  // One sound per treasure: the shop buy and the deck's.
  expect(await played(ola)).toEqual(Array(2).fill('/cardimg/assets/sounds/treasure-gain.mp3'));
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
  const next = pages.find((p) => p !== active);
  if (!next) {
    throw new Error('no pages');
  }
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
  await expect.poll(async () => (await turnWatch(next)).pass, { timeout: 5000 }).not.toBeNull();
  const { pass: at } = await turnWatch(next);
  if (!at) {
    throw new Error('no pass during the banner');
  }
  expect(at.turn).toBeGreaterThan(before.turn);
  expect(at.active).toBe(at.you);
  expect((await turnWatch(active)).banner).toBe(true);
  // The server took the pass: the game moved on, with no error.
  await expect.poll(async () => (await seen(next)).step, { timeout: 5000 }).toBeGreaterThan(at.step);
  await expect(next.locator('.action-error')).toHaveText('');
  await shot(next, 'turn-banner-pass');
  // Once the others pass too, the turn's loot draw follows.
  await settle(pages, click, async () => (await turnWatch(next)).draw);
  await shot(next, 'turn-banner-draw', 600);
  await expect(next.getByTestId('turn-banner')).toHaveCount(0, { timeout: 5000 });
  await shot(next, 'turn-banner-after');
  // Only the new active player hears the turn start (20.17).
  const turnStart = '/cardimg/assets/sounds/turn-start.mp3';
  expect((await played(next)).filter((f) => f === turnStart)).toEqual([turnStart]);
  expect((await played(active)).filter((f) => f === turnStart)).toEqual([]);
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
  return page.evaluate(
    ({ done, later }) => {
      const w = window as unknown as Window & {
        fed?: { allowed: SentIntent[]; turn: number };
      };
      const s = w.fourSouls.atTable();
      const game = structuredClone(s.game);
      const you = s.lobby.table?.you ?? 0;
      if (!game) {
        throw new Error('no game');
      }
      const fed = (w.fed ??= { allowed: game.allowed ?? [], turn: game.view.turn.number });
      const own = fed.allowed.some((a) => a.kind === 5) ? fed.allowed : [...fed.allowed, { player: you, kind: 5 }];
      const allowed = done ? fed.allowed.filter((a) => a.kind === 0 || a.kind === 1) : own;
      const view = { ...game.view, turn: { ...game.view.turn, number: fed.turn + later } };
      s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [], allowed, view } });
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
  await expect.poll(() => cues(active), { timeout: 5000 }).toHaveLength(1);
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
  await expect.poll(() => cues(active), { timeout: 5000 }).toHaveLength(2);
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
  await expect.poll(() => cues(active), { timeout: 5000 }).toHaveLength(1);
  const [cue = 0] = await cues(active);
  expect(cue - next).toBeGreaterThan(feel.endTurn.cue * 1000 - 100);
});

// feedCents plays the viewer's game again as the next update, with
// their cents changed by n (20.11), and says what they were.
async function feedCents(page: Page, n: number): Promise<{ was: number; at: number }> {
  return page.evaluate((n) => {
    const s = window.fourSouls.atTable();
    const game = structuredClone(s.game);
    const you = s.lobby.table?.you ?? 0;
    const me = game?.view.players.find((p) => p.id === you);
    if (!game || !me) {
      throw new Error('no game');
    }
    const was = me.cents;
    me.cents += n;
    const at = performance.now();
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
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
