// The transitions of a held hand card (37.24). Each case names where its
// expected result comes from: UC-13, ADR 027 "Playing from the hand"
// (ADR), or the fix that set it. None is read off the code.
import { describe, expect, it } from 'vitest';
import { feel } from './feel';
import { heard, holdStep, inFan, type Can, type Hold, type HoldCommand, type HoldEvent } from './handHold';
import type { AppState } from './store/state';

const at = (x: number, y: number) => ({ x, y });
const far = feel.play.drag + 30;
const board = { x: 300, y: -200, board: true };
const off = { x: 60, y: 10, board: false };

// The hold in each mode, as a player gets there: pressed at 10, 10.
const pressed: Hold = { ...inFan, press: 1, from: at(10, 10) };
const dragged: Hold = { ...pressed, mode: 'drag', dragged: true, offset: at(50, 0) };
const stopped: Hold = { ...dragged, mode: 'stopped' };
const follow: Hold = { ...inFan, mode: 'follow', from: at(10, 10), offset: at(50, 0) };
const lift: Hold = { ...inFan, mode: 'lift', mouse: false };
const wait: Hold = { ...inFan, mode: 'wait', offset: at(290, -210), step: 7 };

const press = (o: object = {}): HoldEvent => ({ on: 'press', ...at(10, 10), pointer: 1, mouse: true, main: true, can: 'play', aiming: false, ...o });
const move = (o: object = {}): HoldEvent => ({ on: 'move', ...off, pointer: 1, down: true, can: 'play', ...o });
const release = (o: object = {}): HoldEvent => ({ on: 'release', ...off, pointer: 1, can: 'play', step: 7, ...o });
const click = (o: object = {}): HoldEvent => ({ on: 'click', ...at(10, 10), can: 'play', ...o });
const place = (o: object = {}): HoldEvent => ({ on: 'place', board: true, button: false, can: 'play', step: 7, ...o });
const answer = (o: object = {}): HoldEvent => ({ on: 'answer', step: 7, sent: 7, more: false, ...o });
const back: HoldEvent = { on: 'back' };

// goes home, or waits: the ends of a hold.
const home: Partial<Hold> = { mode: 'fan', press: null, offset: null, over: false };
const homeRun = ['flat', 'free', 'fly'];
const waits: Partial<Hold> = { mode: 'wait', press: null, over: false, step: 7 };
const playRun = ['play', 'flat', 'free', 'drop'];

const names = (run: HoldCommand[]) => run.map((c) => (c.do === 'sound' ? c.name : c.do));

type Case = [why: string, from: Hold, event: HoldEvent, to: Partial<Hold>, run: string[]];

const cases: Record<string, Case[]> = {
  'a press': [
    ['37.3: the pointer is captured from the press', inFan, press(), { mode: 'fan', press: 1, from: at(10, 10) }, ['capture']],
    ['UC-13 2n: a target card may be dragged too', inFan, press({ can: 'aim' }), { press: 1 }, ['capture']],
    ['ADR 12.11: an unplayable card is not dragged', inFan, press({ can: 'no' }), { press: null }, []],
    ['UC-13 2o: a finger\'s press makes the click a tap', inFan, press({ mouse: false }), { mouse: false }, ['capture']],
    ['UC-13 2j: and the mouse\'s a click again', { ...inFan, mouse: false }, press(), { mouse: true }, ['capture']],
    ['UC-13 2l: a right press is no drag', inFan, press({ main: false }), { press: null }, []],
    ['UC-13 2o: a lifted card can still be dragged', lift, press({ mouse: false }), { mode: 'lift', press: 1 }, ['capture']],
    ['37.3: the next press ends the wait for a drag\'s click, playable or not', { ...inFan, dragged: true }, press({ can: 'no' }), { dragged: false }, []],
    ['ADR 2.9: none is picked up while another card aims', inFan, press({ aiming: true }), { press: null }, []],
    ['UC-13 2m: a waiting card stays where it was let go', wait, press(), { mode: 'wait', press: null, offset: at(290, -210) }, []],
    ['UC-13 2n: a stopped card stays while it aims', { ...stopped, press: null }, press({ can: 'aim' }), { mode: 'stopped', press: null }, []],
  ],
  'a move of the pressed pointer': [
    ['UC-13 2j: under 8 px it is no drag', pressed, move({ x: 10, y: 10 - feel.play.drag + 1 }), { mode: 'fan', press: 1 }, []],
    [
      'ADR 13.1, 13.6, 13.9: from 8 px it is picked up: sound, growth, tilt',
      pressed,
      move({ x: 10, y: 10 + feel.play.drag }),
      { mode: 'drag', offset: at(0, feel.play.drag), over: false, dragged: true },
      ['capture', 'cardGrab', 'unzoom', 'hold', 'halt', 'feel', 'grow', 'tilt'],
    ],
    ['UC-13 2k, 37.3: a flick straight onto the board: gold at once', pressed, move(board), { mode: 'drag', offset: at(290, -210), over: true }, ['capture', 'cardGrab', 'unzoom', 'hold', 'halt', 'feel', 'grow', 'tilt']],
    ['UC-13 2o: a lifted card is picked up already: no second sound or growth', { ...lift, press: 1, from: at(10, 10) }, move({ x: far }), { mode: 'drag', dragged: true, offset: at(far - 10, 0) }, ['capture', 'halt', 'feel', 'tilt']],
    ['UC-13 2j: it follows the pointer', dragged, move(), { mode: 'drag', offset: at(50, 0), over: false }, ['tilt']],
    ['UC-13 2k: gold over the board', dragged, move(board), { over: true }, ['tilt']],
    ['UC-13 2k: green again off it', { ...dragged, over: true }, move(), { over: false }, ['tilt']],
    ['another finger does not move it', dragged, move({ pointer: 2, ...board }), dragged, []],
    ['37.3: with no press a hover picks nothing up', inFan, move(board), inFan, []],
    ['37.3: a release that was missed clears the press', pressed, move({ down: false, ...board }), { mode: 'fan', press: null }, []],
    ['37.3: a dragged card then goes home, and is not played', dragged, move({ down: false, ...board }), home, homeRun],
  ],
  'a drag that aims': [
    ['ADR 13.10, 13.11: on the board it stops at its last place off it, and aims', dragged, move({ can: 'aim', ...board }), { mode: 'stopped', press: 1, offset: at(50, 0), over: false }, ['flat', 'free', 'aim']],
    ['37.3: a flick of one move stops and aims as well', pressed, move({ can: 'aim', ...board }), { mode: 'stopped', press: 1, dragged: true }, ['capture', 'cardGrab', 'unzoom', 'hold', 'halt', 'feel', 'grow', 'flat', 'free', 'aim']],
    ['UC-13 2n: over the board it stays there', stopped, move({ can: 'aim', ...board }), stopped, []],
    ['ADR 13.12: back below the board the drag goes on', stopped, move({ can: 'aim' }), { mode: 'drag', press: 1, offset: at(50, 0) }, ['unaim', 'hold', 'feel', 'tilt']],
    ['ADR 13.13: let go, it plays at the target there; elsewhere the aim stays', stopped, release({ can: 'aim', ...board }), { mode: 'stopped', press: null, offset: at(50, 0) }, ['target']],
    ['37.3: a release that was missed leaves the aim', stopped, move({ down: false, ...board }), { mode: 'stopped', press: null }, []],
  ],
  'the release of a drag': [
    ['UC-13 2k: over the board it plays, and waits there (2m)', { ...dragged, offset: at(290, -210), over: true }, release(board), { ...waits, offset: at(290, -210) }, playRun],
    ['UC-13 2l: off the board it goes home, nothing sent', dragged, release(), home, homeRun],
    ['ADR 12.11: a card that can no longer be played goes home', dragged, release({ can: 'no', ...board }), home, homeRun],
    ['UC-13 2n: a card that needs a target now is not sent without one', dragged, release({ can: 'aim', ...board }), home, homeRun],
    ['another finger lets nothing go', dragged, release({ pointer: 2, ...board }), dragged, []],
    ['a plain click ends the press', pressed, release(), { mode: 'fan', press: null }, []],
    ['UC-13 2o: a tap on a lifted card: the tap itself decides', { ...lift, press: 1 }, release(), { mode: 'lift', press: null }, []],
    ['UC-13 2l: after Esc the release does nothing', { ...inFan, dragged: true }, release(board), { mode: 'fan', dragged: true }, []],
  ],
  'a pointer taken away': [
    ['UC-13 2l: a dragged card goes home', { ...dragged, over: true }, { on: 'cancel' }, home, homeRun],
    ['ADR 13.13: a stopped card\'s aim stays', stopped, { on: 'cancel' }, { mode: 'stopped', press: null }, []],
    ['a press ends', pressed, { on: 'cancel' }, { mode: 'fan', press: null }, []],
  ],
  'a click on the card': [
    ['ADR 13.1, 13.6, 13.9: by mouse it is picked up: sound, growth, tilt', inFan, click(), { mode: 'follow', press: null, from: at(10, 10), offset: null }, ['cardGrab', 'unzoom', 'hold', 'halt', 'feel', 'grow']],
    ['ADR 13.28: a tap lifts it in the fan; no tilt', { ...inFan, mouse: false }, click(), { mode: 'lift', offset: null }, ['cardGrab', 'unzoom', 'hold', 'halt']],
    ['ADR 13.9, UC-13 2e: a target card sounds and aims from the fan', inFan, click({ can: 'aim' }), { mode: 'fan', offset: null }, ['cardGrab', 'aim']],
    ['ADR 13.14: an unplayable one is not picked up', inFan, click({ can: 'no' }), inFan, []],
    ['UC-13 2m: a waiting card is played already', wait, click(), wait, []],
    ['37.3: the click that ends a drag is over', { ...inFan, dragged: true }, { on: 'swallowed' }, { mode: 'fan', dragged: false }, []],
  ],
  'a card held by a click or a tap': [
    ['UC-13 2j: it follows the pointer, button up', follow, { on: 'follow', ...off }, { mode: 'follow', offset: at(50, 0), over: false }, ['tilt']],
    ['UC-13 2k: gold over the board', follow, { on: 'follow', ...board }, { offset: at(290, -210), over: true }, ['tilt']],
    ['ADR 13.28: a lifted card stays in the fan', lift, { on: 'follow', ...board }, lift, []],
    ['ADR 13.2: a click on the board plays it', { ...follow, over: true }, place(), { ...waits, offset: at(50, 0) }, playRun],
    ['ADR 13.29: a tap on the board plays it', lift, place(), { ...waits, offset: null }, playRun],
    ['ADR 13.2: anywhere else puts it back', follow, place({ board: false }), home, homeRun],
    ['ADR 13.29: so does a tap', lift, place({ board: false }), home, homeRun],
    ['ADR 13.3: and a click on a button of the board', follow, place({ button: true }), home, homeRun],
    ['ADR 12.11: one that can no longer be played goes home', follow, place({ can: 'no' }), home, homeRun],
    ['37.3: a late click plays nothing twice', wait, place(), wait, []],
  ],
  'a right click or Esc': [
    ['ADR 13.4: a dragged card goes home', dragged, back, home, homeRun],
    ['ADR 13.4: one held by a click', follow, back, home, homeRun],
    ['UC-13 2l: a lifted one', lift, back, home, homeRun],
    ['UC-13 2m: a played card waits on', wait, back, wait, []],
    ['ADR 13.15: a stopped card is the aim\'s', stopped, back, stopped, []],
    ['a card in the fan stays', pressed, back, pressed, []],
  ],
  // ADR 13.2: anything but the board puts a held card back.
  'another card picked up': [
    ['a card held by a click goes home', { ...follow, over: true }, { on: 'other' }, home, homeRun],
    ['a lifted one too', lift, { on: 'other' }, home, homeRun],
    ['and one dragged by another finger', dragged, { on: 'other' }, home, homeRun],
    ['UC-13 2m: a played card waits on', wait, { on: 'other' }, wait, []],
  ],
  'the store': [
    ['ADR 13.13: the aim ended with a play: a stopped card waits there', stopped, { on: 'aimed', sent: true, step: 7 }, { ...waits, offset: at(50, 0) }, ['flat', 'free', 'drop']],
    ['UC-13 2e: a card aimed from the fan waits there', inFan, { on: 'aimed', sent: true, step: 7 }, { ...waits, offset: null }, ['flat', 'free', 'drop']],
    ['ADR 13.15: the aim was cancelled: a stopped card goes home', stopped, { on: 'aimed', sent: false, step: 7 }, home, homeRun],
    ['ADR 13.12: the drag that goes on ended the aim', dragged, { on: 'aimed', sent: false, step: 7 }, dragged, []],
    ['UC-13 2f: its target is asked on the table: the aim lifts it', wait, { on: 'aims' }, home, ['undrop', ...homeRun]],
    ['ADR 13.11: a stopped card aims already', stopped, { on: 'aims' }, stopped, []],
    ['UC-13 2m: no answer yet', wait, answer(), { ...waits, offset: at(290, -210) }, []],
    ['ADR 13.18, 13.20: refused, with its sound', wait, answer({ sent: null }), home, ['playRefused', 'undrop', ...homeRun]],
    ['ADR 13.24: answered, and still in the hand', wait, answer({ step: 8, sent: null }), home, ['undrop', ...homeRun]],
    ['ADR 13.25: aimed already, it waits on, for the next answer', wait, answer({ step: 8, sent: null, more: true }), { ...waits, step: 8 }, []],
    ['an answer is for a waiting card only', dragged, answer({ step: 8, sent: null }), dragged, []],
  ],
  'a card that leaves the hand': [
    ['37.3: a lifted card is held no more', lift, { on: 'gone' }, home, ['flat', 'free']],
    ['37.3: nor a dragged one', dragged, { on: 'gone' }, home, ['flat', 'free']],
    ['UC-13 2m: a played one is DropLayer\'s', wait, { on: 'gone' }, wait, []],
  ],
  // 37.3 (FR-23): held from where it was drawn.
  'a grab on the way home': [
    ['a dragged card', dragged, { on: 'halted', d: at(5, -100) }, { offset: at(55, -100), from: at(5, 110) }, []],
    ['one picked up by a click', { ...follow, offset: null }, { on: 'halted', d: at(5, -100) }, { offset: at(5, -100), from: at(5, 110) }, []],
    ['ADR 13.10: one that stopped at once stays at its last place off the board', { ...stopped, offset: at(0, 0) }, { on: 'halted', d: at(5, -100) }, { mode: 'stopped', offset: at(5, -100), from: at(5, 110) }, []],
    ['ADR 13.28: a lifted card lies in the fan at once', lift, { on: 'halted', d: at(5, -100) }, lift, []],
  ],
};

describe.each(Object.entries(cases))('%s', (_, list) => {
  it.each(list)('%s', (_why, from, event, to, run) => {
    const next = holdStep(from, event);
    expect(next.hold).toEqual({ ...next.hold, ...to });
    expect(names(next.run)).toEqual(run);
  });
});

describe('the commands\' points', () => {
  it('tilts from the press on, and from the pointer once lifted (ADR "Drag" 1)', () => {
    expect(holdStep(pressed, move()).run).toContainEqual({ do: 'feel', ...at(10, 10) });
    expect(holdStep({ ...lift, press: 1 }, move()).run).toContainEqual({ do: 'feel', ...at(60, 10) });
    expect(holdStep(pressed, move()).run).toContainEqual({ do: 'tilt', ...at(60, 10) });
  });

  it('captures the pressed pointer and picks where it is let go (UC-13 2n)', () => {
    expect(holdStep(inFan, press({ pointer: 5 })).run).toEqual([{ do: 'capture', pointer: 5 }]);
    expect(holdStep(stopped, release(board)).run).toEqual([{ do: 'target', ...at(300, -200) }]);
  });

  it('follows from where it was grabbed on its way home (37.3)', () => {
    const grabbed = holdStep(holdStep(pressed, move({ x: 20, y: 10 })).hold, { on: 'halted', d: at(100, -300) }).hold;
    // The pointer stays on the same point of the card.
    expect(holdStep(grabbed, move({ x: 25, y: 12 })).hold.offset).toEqual(at(115, -298));
  });
});

// store is the part of the store a hand card hears: seat 0 holds card 5.
type Heard = Pick<AppState, 'aiming' | 'aimed' | 'sent' | 'game' | 'held'>;
function store({ step = 7, sent = null, aiming = null, aimed = null, held = null, hand = [5], activating }: { step?: number; sent?: number | null; aiming?: number | null; aimed?: number | null; held?: number | null; hand?: number[]; activating?: number } = {}): Heard {
  return {
    sent,
    held,
    aiming: aiming === null ? null : { source: aiming, targets: [] },
    aimed: aimed === null ? null : { step: aimed, target: { player: 0 } },
    game: { step, view: { players: [{ hand: hand.map((id) => ({ id })) }], ...(activating === undefined ? {} : { activating }) } },
  } as unknown as Heard;
}

describe('what a hand card hears of the store', () => {
  it.each<[string, Heard, Heard, HoldEvent | null]>([
    ['UC-13 2e: its aim', store({ aiming: 5 }), store(), { on: 'aims' }],
    ['another card\'s aim is not its own', store({ aiming: 6 }), store(), null],
    ['UC-13 2e: a cancelled aim sent nothing', store(), store({ aiming: 5 }), { on: 'aimed', sent: false, step: 7 }],
    ['UC-13 2e: a pick sent the play first', store({ sent: 7 }), store({ aiming: 5, sent: 7 }), { on: 'aimed', sent: true, step: 7 }],
    ['ADR 13.20: a refusal clears sent at the same step', store(), store({ sent: 7 }), { on: 'answer', step: 7, sent: null, more: false }],
    ['ADR 13.20: the next step is the answer', store({ step: 8 }), store({ sent: 7 }), { on: 'answer', step: 8, sent: null, more: false }],
    ['ADR 13.25: its target was aimed already', store({ step: 8, activating: 5, aimed: 7 }), store({ sent: 7, aimed: 7 }), { on: 'answer', step: 8, sent: null, more: true }],
    ['ADR 13.25: and is picked by now', store({ step: 8, activating: 5, sent: 8 }), store({ step: 8, activating: 5, aimed: 7 }), { on: 'answer', step: 8, sent: 8, more: true }],
    ['ADR 13.24: another card asks', store({ step: 8, activating: 6, aimed: 7 }), store({ sent: 7, aimed: 7 }), { on: 'answer', step: 8, sent: null, more: false }],
    ['ADR 13.21: a card that left the hand is DropLayer\'s', store({ step: 8, hand: [6] }), store({ sent: 7 }), null],
    ['ADR 13.2: another card was picked up', store({ held: 6 }), store({ held: 5 }), { on: 'other' }],
    ['its own pick-up is not another\'s', store({ held: 5 }), store(), null],
    ['nor is another card put back', store(), store({ held: 6 }), null],
    ['nothing of the play changed', store(), store(), null],
  ])('%s', (_, s, prev, event) => {
    expect(heard(5, s, prev)).toEqual(event);
  });
});

// dice is a seeded random source (mulberry32), so a failure repeats.
function dice(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * n);
  };
}

// Table is a hand of cards at a little store, as useHandHold.ts runs
// them: each command changes the store, and each change of the store
// tells every card. It counts what each hold sends and the loops on.
class Table {
  readonly holds = new Map<number, Hold>();
  readonly sends = new Map<number, number>();
  readonly loops = new Map<number, boolean>();
  s = store();

  constructor(readonly ids: number[]) {
    for (const id of ids) {
      this.holds.set(id, inFan);
      this.sends.set(id, 0);
      this.loops.set(id, false);
    }
    this.set({});
  }

  hold(id: number): Hold {
    return this.holds.get(id) ?? inFan;
  }

  set(o: Parameters<typeof store>[0] & object): void {
    const prev = this.s;
    const now = { step: prev.game?.step ?? 0, sent: prev.sent, aiming: prev.aiming?.source ?? null, aimed: prev.aimed?.step ?? null, held: prev.held, hand: this.ids };
    this.s = store({ ...now, ...o });
    for (const id of this.ids) {
      const e = heard(id, this.s, prev);
      if (e) {
        this.send(id, e);
      }
    }
  }

  send(id: number, e: HoldEvent, target = false): void {
    const next = holdStep(this.hold(id), e);
    this.holds.set(id, next.hold);
    if (next.hold.mode === 'fan') {
      this.sends.set(id, 0);
    }
    const step = this.s.game?.step ?? 0;
    for (const c of next.run) {
      switch (c.do) {
        case 'play':
          this.sends.set(id, (this.sends.get(id) ?? 0) + 1);
          this.set({ sent: step });
          break;
        case 'target':
          if (target) {
            this.sends.set(id, (this.sends.get(id) ?? 0) + 1);
            this.set({ sent: step });
            this.set({ aiming: null, aimed: step });
          }
          break;
        case 'aim':
          this.set({ aiming: id });
          break;
        case 'unaim':
          this.set({ aiming: null });
          break;
        case 'hold':
          this.set({ held: id });
          break;
        case 'free':
          this.set({ held: this.s.held === id ? null : this.s.held });
          break;
        case 'halt':
          this.send(id, { on: 'halted', d: at(30, -40) });
          break;
        case 'feel':
          this.loops.set(id, true);
          break;
        case 'flat':
          this.loops.set(id, false);
          break;
        default:
      }
    }
  }
}

const inHand = (h: Hold) => h.mode === 'drag' || h.mode === 'follow' || h.mode === 'lift';

// randomEvent is any event with any values: also ones no pointer makes.
function randomEvent(d: (n: number) => number, can: Can, aiming: boolean, step: number): HoldEvent {
  const p = { x: d(4) * 40, y: d(4) * 40, pointer: d(4) === 0 ? 2 : 1, board: d(2) === 0, can, step };
  const list: HoldEvent[] = [
    { on: 'press', ...p, mouse: d(2) === 0, main: d(5) > 0, aiming },
    { on: 'move', ...p, down: d(8) > 0 },
    { on: 'move', ...p, down: true },
    { on: 'move', ...p, down: true },
    { on: 'release', ...p },
    { on: 'cancel' },
    { on: 'click', ...p },
    { on: 'swallowed' },
    { on: 'follow', ...p },
    { on: 'place', ...p, button: d(4) === 0 },
    { on: 'back' },
    { on: 'gone' },
  ];
  return list[d(list.length)] ?? { on: 'back' };
}

// faults are the rules of a hold that a table breaks after an event of
// card id.
function faults(t: Table, id: number, e: HoldEvent, before: Hold): string[] {
  const out: string[] = [];
  const held = t.ids.filter((i) => inHand(t.hold(i)));
  if (held.length > 1) {
    out.push('two cards are held');
  }
  if (t.s.held !== (held[0] ?? null)) {
    out.push('the store names another held card');
  }
  for (const i of t.ids) {
    const h = t.hold(i);
    const says = (bad: boolean, what: string) => {
      if (bad) {
        out.push(`${h.mode}: ${what}`);
      }
    };
    says((t.sends.get(i) ?? 0) > 1, 'played twice');
    says(t.loops.get(i) !== (h.mode === 'drag' || h.mode === 'follow'), 'the loops do not match');
    says((h.mode === 'fan' || h.mode === 'lift') && h.offset !== null, 'drawn away from the fan');
    says((h.mode === 'drag' || h.mode === 'stopped') && h.offset === null, 'drawn in the fan');
    says(h.over && h.mode !== 'drag' && h.mode !== 'follow', 'gold, but not held');
    says(h.press !== null && (h.mode === 'follow' || h.mode === 'wait'), 'pressed');
    says(h.mode === 'drag' && h.press === null, 'dragged by no pointer');
    says(h.mode === 'stopped' && t.s.aiming?.source !== i, 'stopped, but aims at nothing');
  }
  const now = t.hold(id);
  if ((e.on === 'cancel' || (e.on === 'release' && e.pointer === before.press)) && (now.press !== null || now.mode === 'drag')) {
    out.push('still pressed after the release');
  }
  return out;
}

// randomRun plays random events on the cards, 4 to play and 5 to aim; it
// returns the first fault with the events that led to it.
function randomRun(seed: number, ids: number[]): string | null {
  const d = dice(seed);
  const t = new Table(ids);
  const log: string[] = [];
  for (let i = 0; i < 60; i++) {
    const id = ids[d(ids.length)] ?? 0;
    const before = t.hold(id);
    const step = t.s.game?.step ?? 0;
    // Nothing can be done while an answer is waited for (GameScreen).
    const can = t.s.sent !== null || d(20) === 0 ? 'no' : id % 2 === 0 ? 'play' : 'aim';
    let e = randomEvent(d, can, t.s.aiming !== null && t.s.aiming.source !== id, step);
    const r = d(12);
    if (r === 0) {
      e = { on: 'answer', step, sent: null, more: false };
      t.set(t.s.sent === null ? { aiming: null } : { sent: null, aimed: null });
    } else if (r === 1) {
      e = { on: 'answer', step: step + 1, sent: null, more: false };
      t.set({ step: step + 1, sent: null, aiming: null, aimed: null });
    } else {
      t.send(id, e, d(2) === 0);
    }
    log.push(`${String(id)} ${JSON.stringify(e)}`);
    const bad = faults(t, id, e, before);
    if (bad.length > 0) {
      return `seed ${String(seed)}: ${bad.join('; ')} after\n${log.join('\n')}`;
    }
  }
  // However it went: Esc, and the server's answer, free every card.
  for (const id of ids) {
    t.send(id, { on: 'cancel' });
    t.send(id, { on: 'back' });
  }
  t.set({ aiming: null });
  t.set({ step: (t.s.game?.step ?? 0) + 1, sent: null, aimed: null });
  const left = ids.filter((id) => t.hold(id).mode !== 'fan');
  return left.length > 0 || t.s.held !== null ? `seed ${String(seed)}: still held after\n${log.join('\n')}` : null;
}

const seeds = Array.from({ length: 3000 }, (_, i) => i + 1);

describe('random events', () => {
  it('one card: never stuck, never sent twice, let go with its pointer', () => {
    expect(seeds.map((s) => randomRun(s, [4])).find((x) => x !== null)).toBeUndefined();
    expect(seeds.map((s) => randomRun(s, [5])).find((x) => x !== null)).toBeUndefined();
  });

  it('a hand: never two cards held', () => {
    expect(seeds.map((s) => randomRun(s, [4, 5, 6])).find((x) => x !== null)).toBeUndefined();
  });
});
