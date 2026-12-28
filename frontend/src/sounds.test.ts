import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sounds } from './bridge';
import { feel } from './feel';
import { must } from './testing';

const hit = '/cardimg/assets/sounds/attack-hit-1.mp3';
const cast = '/cardimg/assets/sounds/effect-cast.mp3';
const impact = '/cardimg/assets/sounds/effect-impact.mp3';
const dice = '/cardimg/assets/sounds/dice-roll.mp3';
const deal = '/cardimg/assets/sounds/loot-draw.mp3';
const death = '/cardimg/assets/sounds/player-died.mp3';
const gain = '/cardimg/assets/sounds/treasure-gain.mp3';
const soul = '/cardimg/assets/sounds/soul-gain.mp3';

const cueFile = '/cardimg/assets/sounds/end-turn-cue.mp3';

const lands = ['1', '2', '3'].map((i) => `/cardimg/assets/sounds/loot-land-${i}.mp3`);

const none: Sounds = {
  attackHit: [],
  effectCast: [],
  effectImpact: [],
  diceRoll: [],
  lootDraw: [],
  playerDied: [],
  treasureGain: [],
  soulGain: [],
  attackHit2: [],
  attackHit3: [],
  lootLand: [],
  lootDrawOther: [],
  dragBed: [],
  dragAir: [],
  turnStart: [],
  cardPlayOther: [],
  endTurnCue: [],
  timerTick: [],
  timerLast: [],
  choiceDeal: [],
  choicePick: [],
  cardGrab: [],
  aimCancel: [],
  playRefused: [],
  historyHover: [],
  choiceUnpick: [],
  choiceConfirm: [],
};

const all: Sounds = {
  ...none,
  attackHit: [hit],
  effectCast: [cast],
  effectImpact: [impact],
  diceRoll: [dice],
  lootDraw: [deal],
  playerDied: [death],
  treasureGain: [gain],
  soulGain: [soul],
  lootLand: lands,
};

// FakeParam is a gain that moves with the mixer's time, as Web Audio's.
class FakeParam {
  private from = { value: 1, at: 0 };
  private to: { value: number; at: number } | undefined;
  ramps: [number, number][] = [];
  constructor(private readonly ctx: { currentTime: number }) {}
  get value(): number {
    const { from, to } = this;
    if (!to) {
      return from.value;
    }
    const part = Math.min(1, (this.ctx.currentTime - from.at) / (to.at - from.at));
    return from.value + (to.value - from.value) * part;
  }
  set value(v: number) {
    this.setValueAtTime(v, this.ctx.currentTime);
  }
  cancelScheduledValues(): void {
    this.setValueAtTime(this.value, this.ctx.currentTime);
  }
  setValueAtTime(value: number, at: number): void {
    this.from = { value, at };
    this.to = undefined;
  }
  linearRampToValueAtTime(value: number, at: number): void {
    this.to = { value, at };
    this.ramps.push([value, at]);
  }
}

// FakeNode is a gain or a source: to is what it is connected to.
class FakeNode {
  to: FakeNode | undefined;
  connect(to: FakeNode): void {
    this.to = to;
  }
  disconnect(): void {
    this.to = undefined;
  }
}

class FakeGain extends FakeNode {
  gain: FakeParam;
  constructor(ctx: { currentTime: number }) {
    super();
    this.gain = new FakeParam(ctx);
  }
}

class FakeSource extends FakeNode {
  buffer: { url: string } | undefined;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  started: number[] | undefined;
  stopped: number | undefined;
  onended: (() => void) | null = null;
  start(when = 0, offset = 0): void {
    this.started = [when, offset];
  }
  stop(at = 0): void {
    this.stopped = at;
  }
}

// FakeContext is the mixer. blocked: the webview lets it start only from
// the player's own input, which wake stands for.
class FakeContext {
  static made: FakeContext[] = [];
  static blocked = false;
  state = FakeContext.blocked ? 'suspended' : 'running';
  currentTime = 2;
  destination = new FakeNode();
  gains: FakeGain[] = [];
  sources: FakeSource[] = [];
  private waiting: (() => void)[] = [];
  constructor() {
    FakeContext.made.push(this);
  }
  createGain(): FakeGain {
    const g = new FakeGain(this);
    this.gains.push(g);
    return g;
  }
  createBufferSource(): FakeSource {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  decodeAudioData(file: { url: string }): Promise<unknown> {
    const data = signal(100, 800);
    return Promise.resolve({ url: file.url, sampleRate: 1000, getChannelData: () => data });
  }
  resume(): Promise<void> {
    return this.state === 'running' ? Promise.resolve() : new Promise((done) => this.waiting.push(done));
  }
  wake(): void {
    this.state = 'running';
    for (const done of this.waiting.splice(0)) {
      done();
    }
  }
}

// clock is the page's time in ms.
let clock = 0;
// fetched are the files asked for; missing ones fail.
let fetched: string[] = [];
let missing = new Set<string>();
let sounds: typeof import('./sounds');

beforeEach(async () => {
  clock = 60_000;
  fetched = [];
  missing = new Set();
  FakeContext.made = [];
  FakeContext.blocked = false;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('fetch', (url: string) => {
    fetched.push(url);
    return Promise.resolve({ ok: !missing.has(url), statusText: 'Not Found', arrayBuffer: () => Promise.resolve({ url }) });
  });
  // A new module has a new mixer and remembers no sound.
  vi.resetModules();
  sounds = await import('./sounds');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ready waits until every sound asked for is read, decoded and started.
function ready(): Promise<void> {
  return new Promise((done) => setTimeout(done, 0));
}

function mixer(): FakeContext {
  expect(FakeContext.made).toHaveLength(1);
  return must(FakeContext.made[0]);
}

// started are the files that started, in order.
function started(): (string | undefined)[] {
  return FakeContext.made.flatMap((c) => c.sources).filter((s) => s.started).map((s) => s.buffer?.url);
}

// gainsOf are the gains a source goes through on its way out.
function gainsOf(source: FakeSource): number[] {
  const out: number[] = [];
  for (let n = source.to; n; n = n.to) {
    if (n instanceof FakeGain) {
      out.push(n.gain.value);
    }
  }
  return out;
}

// loudness is what a source is heard at: its gains multiplied.
function loudness(source: FakeSource | undefined): number {
  return gainsOf(must(source)).reduce((a, b) => a * b, 1);
}

describe('playSound', () => {
  it('plays each sound from its file', async () => {
    sounds.loadSounds(all);
    for (const s of ['attackHit', 'effectCast', 'effectImpact', 'diceRoll', 'lootDraw', 'playerDied', 'treasureGain', 'soulGain'] as const) {
      sounds.playSound(s);
    }
    await ready();
    expect(started()).toEqual([hit, cast, impact, dice, deal, death, gain, soul]);
  });

  // The files are levelled to one loudness (ADR 022); none gets its own
  // volume. The player's volume (ST-09) scales every sound alike.
  it('plays every sound at the player volume, also one that plays already', async () => {
    sounds.loadSounds({ ...all, endTurnCue: [cueFile] });
    for (const s of ['attackHit', 'diceRoll', 'soulGain'] as const) {
      sounds.playSound(s);
    }
    await ready();
    const { sources } = mixer();
    expect(sources.map(loudness)).toEqual([1, 1, 1]);
    sounds.setSoundVolume(40);
    expect(sources.map(loudness)).toEqual([0.4, 0.4, 0.4]);
    sounds.setSoundVolume(0);
    sounds.playSound('lootDraw');
    await ready();
    expect(sources.map(loudness)).toEqual([0, 0, 0, 0]);
  });

  it('keeps a volume set before the first sound', async () => {
    sounds.setSoundVolume(30);
    sounds.loadSounds(all);
    sounds.playSound('attackHit');
    await ready();
    expect(loudness(mixer().sources[0])).toBe(0.3);
  });

  it('is silent without the private files, and makes no mixer', async () => {
    sounds.loadSounds(none);
    for (const sound of Object.keys(none) as (keyof Sounds)[]) {
      sounds.playSound(sound);
    }
    await ready();
    expect(fetched).toEqual([]);
    expect(FakeContext.made).toEqual([]);
  });

  it('is silent without Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    sounds.loadSounds(all);
    sounds.playSound('attackHit');
    expect(fetched).toEqual([]);
  });

  // A sound with several files plays one of them, each alike (20.17).
  it('picks among the variants at random', async () => {
    sounds.loadSounds(all);
    const random = vi.spyOn(Math, 'random');
    for (const r of [0, 0.32, 0.34, 0.65, 0.67, 0.999]) {
      random.mockReturnValueOnce(r);
      sounds.playSound('lootLand');
      await ready();
      clock += 100;
    }
    expect(started()).toEqual([lands[0], lands[0], lands[1], lands[1], lands[2], lands[2]]);
  });

  // FR-33: Go was asked for the file at every play.
  it('reads a file once, however often it plays', async () => {
    sounds.loadSounds(all);
    for (let i = 0; i < 5; i++) {
      sounds.playSound('diceRoll');
      clock += 100;
    }
    await ready();
    expect(started()).toEqual(Array(5).fill(dice));
    expect(fetched).toEqual([dice]);
  });

  it('is silent when its file fails, and tries again at the next play', async () => {
    sounds.loadSounds(all);
    missing.add(hit);
    sounds.playSound('attackHit');
    await ready();
    expect(started()).toEqual([]);
    missing.clear();
    clock += 100;
    sounds.playSound('attackHit');
    await ready();
    expect(started()).toEqual([hit]);
  });

  it('drops a sound that could start only long after its moment', async () => {
    sounds.loadSounds(all);
    sounds.playSound('attackHit');
    clock += feel.mix.late * 1000 + 1;
    await ready();
    expect(started()).toEqual([]);
  });

  // Else every sound of the blocked time would play at once.
  it('plays nothing of the time the webview blocked it', async () => {
    FakeContext.blocked = true;
    sounds.loadSounds(all);
    sounds.playSound('attackHit');
    sounds.playSound('diceRoll');
    await ready();
    expect(started()).toEqual([]);
    clock += 5000;
    mixer().wake();
    sounds.playSound('soulGain');
    await ready();
    expect(started()).toEqual([soul]);
  });

  it('wakes the mixer at a click or a key, once it has files', () => {
    const wakers: string[] = [];
    vi.stubGlobal('window', { addEventListener: (type: string) => wakers.push(type) });
    sounds.loadSounds(none);
    expect(wakers).toEqual([]);
    sounds.loadSounds(all);
    expect(wakers).toEqual(['pointerdown', 'keydown']);
  });

  it('tells a test each file it is asked for, there or not', () => {
    const heard: string[] = [];
    sounds.onSound((url) => heard.push(url));
    sounds.loadSounds(all);
    missing.add(hit);
    sounds.playSound('attackHit');
    expect(heard).toEqual([hit]);
  });
});

// A long game must not pile up sounds (19.135).
describe('one-shots at once', () => {
  const names = (Object.entries(all) as [keyof Sounds, string[]][]).filter(([, files]) => files.length > 0).map(([sound]) => sound);

  it('lets a sound go as it ends', async () => {
    sounds.loadSounds(all);
    sounds.playSound('attackHit');
    sounds.playSound('diceRoll');
    await ready();
    expect(sounds.liveSounds()).toBe(2);
    const first = must(mixer().sources[0]);
    first.onended?.();
    expect(sounds.liveSounds()).toBe(1);
    expect(first.to).toBeUndefined();
  });

  it('keeps at most 16 over 2000 plays that never end', async () => {
    sounds.loadSounds(all);
    for (let i = 0; i < 2000; i++) {
      sounds.playSound(must(names[i % names.length]));
      clock += 10;
      if (i % 40 === 0) {
        await ready();
      }
    }
    await ready();
    const { sources } = mixer();
    expect(sources).toHaveLength(2000);
    expect(sounds.liveSounds()).toBe(16);
    // The newest play; the older ones stopped and left the mixer.
    expect(sources.slice(-16).every((s) => s.to && s.stopped === undefined)).toBe(true);
    expect(sources.slice(0, -16).some((s) => s.to ?? s.stopped === undefined)).toBe(false);
  });
});

// One sound per moment (20.14, ADR 027 principle 8).
describe('the playback limit', () => {
  it('lets a sound start again only 80 ms after its last start', () => {
    expect(sounds.mayStart(undefined, 5)).toBe(true);
    expect(sounds.mayStart(5, 5)).toBe(false);
    expect(sounds.mayStart(5, 5.079)).toBe(false);
    expect(sounds.mayStart(5, 5.08)).toBe(true);
  });

  it('drops a second start within 80 ms; other sounds still play', async () => {
    sounds.loadSounds(all);
    sounds.playSound('diceRoll');
    clock += 50;
    sounds.playSound('diceRoll');
    sounds.playSound('attackHit');
    await ready();
    clock += 30;
    sounds.playSound('diceRoll');
    await ready();
    expect(started()).toEqual([dice, hit, dice]);
  });
});

// Ducking is the mixer's gain on the rest (ADR 022, ADR 027 "Sounds"
// 10.7): to 20 % over 0.7 s and back over 0.7 s, linear. The cue keeps
// the player's volume.
describe('ducking', () => {
  const play = async (sound: keyof Sounds) => {
    sounds.playSound(sound);
    await ready();
    return must(mixer().sources.at(-1));
  };

  beforeEach(() => {
    sounds.loadSounds({ ...all, endTurnCue: [cueFile] });
    sounds.setSoundVolume(50);
  });

  it('ducks the other sounds while End turn speaks, not the cue', async () => {
    const hitting = await play('attackHit');
    const speaking = await play('endTurnCue');
    const ctx = mixer();
    expect([loudness(hitting), loudness(speaking)]).toEqual([0.5, 0.5]);
    ctx.currentTime += 0.35;
    expect(loudness(hitting)).toBeCloseTo(0.3);
    ctx.currentTime += 0.35;
    expect(loudness(hitting)).toBeCloseTo(0.1);
    // It stays down as long as the cue speaks, for a new sound too.
    ctx.currentTime += 1;
    const rolling = await play('diceRoll');
    expect(loudness(rolling)).toBeCloseTo(0.1);
    expect(loudness(speaking)).toBe(0.5);
    speaking.onended?.();
    ctx.currentTime += 0.35;
    expect(loudness(rolling)).toBeCloseTo(0.3);
    ctx.currentTime += 0.35;
    expect(loudness(rolling)).toBeCloseTo(0.5);
    ctx.currentTime += 10;
    expect(loudness(rolling)).toBeCloseTo(0.5);
  });

  it('comes back from where it got to when a cue ends early', async () => {
    const hitting = await play('attackHit');
    const speaking = await play('endTurnCue');
    const ctx = mixer();
    ctx.currentTime += 0.35;
    speaking.onended?.();
    expect(loudness(hitting)).toBeCloseTo(0.3);
    ctx.currentTime += 0.35;
    expect(loudness(hitting)).toBeCloseTo(0.4);
    ctx.currentTime += 0.35;
    expect(loudness(hitting)).toBeCloseTo(0.5);
  });

  it('stays down until the last of two cues ends', async () => {
    const hitting = await play('attackHit');
    const first = await play('endTurnCue');
    const ctx = mixer();
    ctx.currentTime += 1;
    clock += 1000;
    const second = await play('endTurnCue');
    first.onended?.();
    ctx.currentTime += 1;
    expect(loudness(hitting)).toBeCloseTo(0.1);
    second.onended?.();
    ctx.currentTime += 1;
    expect(loudness(hitting)).toBeCloseTo(0.5);
  });

  it('ducks nothing when the cue cannot play', async () => {
    missing.add(cueFile);
    sounds.playSound('endTurnCue');
    const hitting = await play('attackHit');
    mixer().currentTime += 1;
    expect(loudness(hitting)).toBe(0.5);
  });
});

// signal is a test loop: `quiet` silent samples at each end around
// `loud` samples of a square wave.
function signal(quiet: number, loud: number): Float32Array {
  const data = new Float32Array(quiet * 2 + loud);
  for (let i = 0; i < loud; i++) {
    data[quiet + i] = i % 2 === 0 ? 0.5 : -0.5;
  }
  return data;
}

describe('loopBounds', () => {
  it('skips encoder silence at either end', () => {
    expect(sounds.loopBounds(signal(100, 800), 1000)).toEqual({ start: 0.1, end: 0.9 });
  });

  it('keeps a loop that has none', () => {
    expect(sounds.loopBounds(signal(0, 1000), 1000)).toEqual({ start: 0, end: 1 });
  });

  it('keeps a silent file whole', () => {
    expect(sounds.loopBounds(new Float32Array(500), 1000)).toEqual({ start: 0, end: 0.5 });
  });
});

describe('playLoop', () => {
  const bed = '/cardimg/assets/sounds/drag-bed.mp3';

  it('is silent without the private files or Web Audio', () => {
    sounds.loadSounds({ ...none, dragBed: [bed] });
    const quiet = sounds.playLoop('dragAir');
    quiet.set(0.5, 0.1);
    quiet.stop(0.2);
    vi.stubGlobal('AudioContext', undefined);
    sounds.playLoop('dragBed').stop(0.2);
    expect(FakeContext.made).toEqual([]);
  });

  // The levels are mixer gains (ADR 022): a gain node per loop, the
  // player's volume on the master.
  it('loops past the silence, at its mixer gain, and fades out', async () => {
    sounds.loadSounds({ ...none, dragBed: [bed] });
    sounds.setSoundVolume(40);
    const loop = sounds.playLoop('dragBed');
    await ready();
    const ctx = mixer();
    const source = must(ctx.sources[0]);
    // The loop's gain, the rest's, which a key cue ducks (20.14), the master.
    expect(gainsOf(source)).toEqual([0, 1, 0.4]);
    expect(source.loop).toBe(true);
    expect([source.loopStart, source.loopEnd]).toEqual([0.1, 0.9]);
    expect(source.started).toEqual([0, 0.1]);
    const own = must(ctx.gains.at(-1));
    expect(source.to).toBe(own);
    loop.set(0.15, 0.5);
    expect(own.gain.ramps).toEqual([[0.15, 2.5]]);
    loop.stop(0.2);
    expect(own.gain.ramps.at(-1)).toEqual([0, 2.2]);
    expect(source.stopped).toBe(2.2);
    source.onended?.();
    expect(own.to).toBeUndefined();
    // A stopped loop takes no more gain.
    loop.set(0.5, 0.1);
    expect(own.gain.ramps).toHaveLength(2);
    // A loop is no one-shot: it counts to no limit.
    expect(sounds.liveSounds()).toBe(0);
  });
});
