// Damage sounds (15.50), all from Hearthstone. An attack lands with a
// hit, card to card, by size (20.3). Other damage is a fireball: its cast as the
// shot leaves and its impact as it lands. A thrown die clatters on wood
// as it lands (15.69), each die of several on its own (19.39). Each
// looted card is dealt with a card sound (18.7). A player's death sounds
// with its skull (18.8). Each gained treasure sounds as it flies in
// (18.9). Every soul gained sounds with one sound: as it flies to its
// player, a bonus soul too (18.13), and as the Lost Soul turns to one
// (18.14). The reference client's sounds of step 20 (20.17) are here too;
// each later sub-step of step 20 plays its own: a bigger attack hit
// sounds bigger since 20.3; a held card's two loops since 20.6; another
// player's big played card since 20.9; End turn's cue since 20.10; the
// response timer's ticks since 20.15. A sound may have several files:
// each play picks one at random, all alike, as the reference does. The
// files live only in the private images; without them the game is
// silent.
// Every file is levelled to one loudness (ADR 022), so every sound plays
// at the same level. The player's volume (ST-09) scales them all alike.
// One sound per moment (20.14): one sound never starts twice within
// feel.mix.gap, and a key cue ducks every other sound while it plays.
// Ducking is the mixer's gain on the rest, never a sound's own level.
// Every sound plays from memory through one Web Audio mixer (37.20): a
// file is read and decoded once, at its first play. So no sound holds a
// media player, which browsers cap per page (19.135). At most
// feel.mix.atOnce play at once: a new one past that ends the oldest.
// A key cue leads to the master gain, the player's volume; all else goes
// there through the rest's gain, which a key cue ducks.
import type { Sounds } from './bridge';
import { feel } from './feel';

export type Sound = keyof Sounds;

// level is the player's volume, 0 to 1 (ST-09).
let level = 1;

let urls = new Map<Sound, string[]>();

// loadSounds takes the sound URLs, a list per sound; an empty list is no
// file. With files, each click or key press wakes the mixer: a webview
// lets a page start sound only from the player's own input.
export function loadSounds(s: Sounds): void {
  urls = new Map(Object.entries(s) as [Sound, string[]][]);
  if (typeof window !== 'undefined' && [...urls.values()].some((files) => files.length > 0)) {
    window.addEventListener('pointerdown', out, true);
    window.addEventListener('keydown', out, true);
  }
}

// setSoundVolume sets the player's volume, in percent; 0 is mute.
export function setSoundVolume(percent: number): void {
  level = percent / 100;
  if (mixer) {
    mixer.master.gain.value = level;
  }
}

// keyCues duck every other sound while they play (20.14, ADR 027
// principle 8): the voice line, as the reference's voice ducks.
const keyCues: ReadonlySet<Sound> = new Set<Sound>(['endTurnCue']);

// clock is the page's time, in seconds.
function clock(): number {
  return performance.now() / 1000;
}

// started is when each sound last started, by clock.
const started = new Map<Sound, number>();

// slack is a µs, so a time exactly at a limit never misses it by rounding.
const slack = 1e-6;

// mayStart tells if a sound that last started at last may start again
// at now (20.14): not within feel.mix.gap.
export function mayStart(last: number | undefined, now: number): boolean {
  return last === undefined || now - last >= feel.mix.gap - slack;
}

// listeners hear the file of each sound as it is asked for: test hooks.
const listeners: ((url: string) => void)[] = [];

// onSound calls hear with each played sound's file from now on, with or
// without the file there; for tests (testHooks.ts).
export function onSound(hear: (url: string) => void): void {
  listeners.push(hear);
}

// playSound plays a sound once, one of its files at random; sounds may
// overlap, but one sound never starts twice within feel.mix.gap. A
// sound without a file, one that fails to load, or one that can only
// start feel.mix.late after its moment stays silent: a sound the
// webview blocks must not play at the next click.
export function playSound(sound: Sound): void {
  const files = urls.get(sound) ?? [];
  if (files.length === 0) {
    return;
  }
  const now = clock();
  if (!mayStart(started.get(sound), now)) {
    return;
  }
  started.set(sound, now);
  const url = files[Math.floor(Math.random() * files.length)] ?? '';
  if (__TEST_HOOKS__) {
    for (const hear of listeners) {
      hear(url);
    }
  }
  const m = out();
  if (!m) {
    return;
  }
  void Promise.all([decode(m.ctx, url), m.ctx.state === 'running' ? undefined : m.ctx.resume()]).then(
    ([buffer]) => {
      if (buffer && clock() - now <= feel.mix.late) {
        start(m, buffer, keyCues.has(sound));
      }
    },
    () => undefined,
  );
}

// live are the one-shots playing now, oldest first, each with what to
// do once it is over.
const live = new Map<AudioBufferSourceNode, () => void>();

// start plays a decoded file, first ending the oldest while
// feel.mix.atOnce play. A key cue ducks the rest until it is over.
function start(m: Mixer, buffer: AudioBuffer, cue: boolean): void {
  for (const old of live.keys()) {
    if (live.size < feel.mix.atOnce) {
      break;
    }
    end(old);
  }
  const source = m.ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(cue ? m.master : m.rest);
  source.onended = () => {
    end(source);
  };
  live.set(source, cue ? duck(m) : () => undefined);
  source.start();
}

// end stops a one-shot and takes it off the mixer, so nothing keeps it.
function end(source: AudioBufferSourceNode): void {
  const done = live.get(source);
  if (!done) {
    return;
  }
  live.delete(source);
  source.onended = null;
  source.stop();
  source.disconnect();
  done();
}

// liveSounds is how many one-shots play now.
export function liveSounds(): number {
  return live.size;
}

// speaking is how many key cues play now.
let speaking = 0;

// duck takes the rest down to feel.mix.duck over duckIn, linear (20.14);
// the function it returns ends the cue, and after the last one the rest
// comes back over duckOut, from wherever it got to.
function duck(m: Mixer): () => void {
  speaking++;
  ramp(m.ctx, m.rest.gain, feel.mix.duck, feel.mix.duckIn);
  return () => {
    speaking--;
    if (speaking === 0) {
      ramp(m.ctx, m.rest.gain, 1, feel.mix.duckOut);
    }
  };
}

// ramp moves a gain, linear, from where it is now to `to`.
function ramp(ctx: AudioContext, gain: AudioParam, to: number, over: number): void {
  const now = ctx.currentTime;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(gain.value, now);
  gain.linearRampToValueAtTime(to, now + Math.max(over, 0.001));
}

// Mixer is the one audio context: the rest's gain leads to the master
// gain, the player's volume.
interface Mixer {
  ctx: AudioContext;
  master: GainNode;
  rest: GainNode;
}

let mixer: Mixer | undefined;
const decoded = new Map<string, Promise<AudioBuffer | null>>();

// out is the mixer, made at the first call and woken when it sleeps;
// undefined where the browser has no Web Audio.
function out(): Mixer | undefined {
  if (typeof AudioContext === 'undefined') {
    return undefined;
  }
  if (!mixer) {
    try {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = level;
      master.connect(ctx.destination);
      const rest = ctx.createGain();
      rest.connect(master);
      mixer = { ctx, master, rest };
    } catch {
      return undefined;
    }
  }
  if (mixer.ctx.state !== 'running') {
    mixer.ctx.resume().catch(() => undefined);
  }
  return mixer;
}

// decode loads and decodes a file once; a file that fails is null, and
// its next play tries again.
function decode(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
  let p = decoded.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((b) => ctx.decodeAudioData(b))
      .catch(() => {
        decoded.delete(url);
        return null;
      });
    decoded.set(url, p);
  }
  return p;
}

// loopBounds is where a loop's sound starts and ends, in seconds. An
// MP3 may have a few ms of encoder silence at either end, and some
// browsers keep it; the loop skips it, or it would tick at each turn.
// It finds the first and last 2 ms window at a quarter of the loop's
// overall RMS or more.
export function loopBounds(data: Float32Array, rate: number): { start: number; end: number } {
  const n = data.length;
  const win = Math.max(1, Math.round(rate * 0.002));
  let sum = 0;
  for (const v of data) {
    sum += v * v;
  }
  const floor = (sum / Math.max(n, 1)) * 0.25 * 0.25;
  const loud = (from: number): boolean => {
    const part = data.subarray(from, Math.min(from + win, n));
    let s = 0;
    for (const v of part) {
      s += v * v;
    }
    return s / Math.max(part.length, 1) >= floor;
  };
  let start = 0;
  while (start < n && !loud(start)) {
    start += win;
  }
  let end = n;
  while (end > start && !loud(Math.max(end - win, start))) {
    end -= win;
  }
  if (end <= start) {
    return { start: 0, end: n / rate };
  }
  return { start: start / rate, end: end / rate };
}

// Loop is a playing loop (20.6): a sound that repeats until it is
// stopped, as a held card's drag-bed and drag-air. A gain node per loop
// sets its level: a mixer gain, never a per-file volume (ADR 022).
export interface Loop {
  // set moves its mixer gain, 0 to 1, to gain over `over` seconds.
  set(gain: number, over: number): void;
  // stop fades it out over `over` seconds and ends it.
  stop(over: number): void;
}

const silent: Loop = { set: () => undefined, stop: () => undefined };

// playLoop starts a loop at gain 0, one of its files at random. A sound
// without a file, a file that fails to load, or a browser without Web
// Audio stays silent.
export function playLoop(sound: Sound): Loop {
  const files = urls.get(sound) ?? [];
  const mixed = files.length > 0 ? out() : undefined;
  const url = files[Math.floor(Math.random() * files.length)];
  if (!mixed || !url) {
    return silent;
  }
  const { ctx } = mixed;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(mixed.rest);
  let source: AudioBufferSourceNode | undefined;
  let stopped = false;
  void decode(ctx, url).then((buffer) => {
    if (!buffer || stopped) {
      gain.disconnect();
      return;
    }
    const { start, end } = loopBounds(buffer.getChannelData(0), buffer.sampleRate);
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = end;
    source.connect(gain);
    source.start(0, start);
  });
  return {
    set: (to, over) => {
      if (!stopped) {
        ramp(ctx, gain.gain, to, over);
      }
    },
    stop: (over) => {
      if (stopped) {
        return;
      }
      stopped = true;
      ramp(ctx, gain.gain, 0, over);
      if (source) {
        const s = source;
        s.onended = () => {
          gain.disconnect();
        };
        s.stop(ctx.currentTime + Math.max(over, 0.001));
      }
    },
  };
}
