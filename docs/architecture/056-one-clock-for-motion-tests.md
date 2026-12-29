# 56. One clock for motion tests

* **Status:** Accepted
* **Date:** 2026-12-29
* **Authors:** @HardDie

---

## Context

1. The tests of motion fail when a page stops for 0.3 s (step 40, ET-05, ET-06).
   1. They need a frame near the end of a motion; a busy page draws none.
   2. Or a sound at its moment; `playSound` drops one that comes too soon.
2. The app keeps time in four ways.
   1. Timers and `requestAnimationFrame`.
   2. Web Animations: `el.animate`, ended by `onfinish`.
   3. Motion 15: its own frames, or Web Animations it builds itself.
   4. CSS animations and transitions.
3. Playwright's page clock drives the first only.
   1. Then the picture and the timers run apart.
4. Trial (2026-12-29, 40.7): three playback tests, four with the calm one.
   1. 20 repeats, each browser, with stops of up to 300 ms.
   2. Numbers: `docs/roadmap/40-e2e-stability.md`, 40.7.

## Considered options

1. **One clock: Playwright's page clock, and a helper that moves the rest by it**
   1. Won. Every repeat passed, in both browsers.
   2. It catches all four planted faults.
   3. The app gives one test hook: Motion's own switch to outside time.
2. **Look ahead: seek each motion to its end as it starts, read, let it play**
   1. Lost. It needs no hook, and reads places well.
   2. Clatters are timers: they still ran late, and the test still failed.
   3. It reads the plan, not what happened: it missed a flight cut short.
   4. It has to know how Motion builds its animations.
3. **Hold each motion and seek it from the test**
   1. Lost. Playback's guard removes a held effect after 4 s.
   2. Timers go on, as in option 2.
4. **Leave them on real time, with longer limits**
   1. Lost. A frame that was never drawn does not come later.

## Decision

Use option 1.

1. The helper is `e2e/tests/clock.ts`.
   1. `withClock`: the page clock, there before the app loads.
   2. `ownTime`: time stops once the table is at rest.
   3. `pass(page, ms)`: time goes by, in frames of 16 ms.
   4. `playOut(page)`: time goes by until playback is at rest.
2. Setup runs in normal time.
3. The hook is `window.fourSouls.motion` (`testHooks.ts`).
   1. Motion's `MotionGlobalConfig` and `processFrame`, both exported for this.
   2. Behind `__TEST_HOOKS__` only (ADR 044).
4. From `ownTime` on, each frame of the page clock:
   1. gives Motion its frame;
   2. sets every animation that ends to its time;
   3. at an end, finishes it and calls its `onfinish`, once.
5. Motions that loop keep real time.
6. What stays on real time:
   1. "every effect ends when its motion does" (19.315).
   2. Real sound (`sounds.spec.ts`) and the sky.
   3. Tests that wait for the server while a motion plays.

## Consequences

### Positive

1. The same frames at the same moments, on any machine.
2. A test can stop at an exact moment, for a check or a picture.
3. Recorders of frames work as they are.

### Negative and risks

1. It cannot see how the browser ends a motion.
   1. A late or lost end event, as 19.315, passes.
2. Motion runs in script here, not on the compositor as for players.
   1. A fault of its Web Animations path passes.
3. Real sound and dropped frames are out of sight.
4. A new version of Motion or Playwright can change what it relies on.
   1. The helper's own test in `helpers.spec.ts` tells.
5. An animation the app pauses or slows down itself would run on.
   1. The app has none today.

### Neutral

1. Pages without `withClock` are not touched.
