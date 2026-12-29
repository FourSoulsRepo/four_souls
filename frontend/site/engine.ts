// Loads the rules engine (ADR 026, 10): Go's wasm_exec.js, then
// site.wasm.gz, unpacked by the browser's DecompressionStream as it
// downloads and compiled as a stream. Both files sit next to the page;
// mise run site puts them there. cmd/website sets globalThis.fourSouls.
import type { CardInfo } from '../src/cards';
import type { Msg } from '../src/locale';
import { setWordCards } from '../src/words';

// Engine is globalThis.fourSouls; every function answers a JSON string
// (docs/wiki/Website-wasm.md), except image: a thumbnail's bytes, or
// null when the build has no images or the path names none (ADR 038).
export interface Engine {
  version(): string;
  sets(): string;
  cards(): string;
  check(payload: string): string;
  // hp is each seat's max HP after the payload's setup (26.13).
  hp(payload: string): string;
  // monsterHP is each monster slot card's max HP after the setup (26.8).
  monsterHP(payload: string): string;
  // stack is a stack link's data after its moves (ADR 039, 4).
  stack(data: string): string;
  notice(): string;
  image(path: string): Uint8Array<ArrayBuffer> | null;
}

// NoticeLine is one line of the fan-game notice; a part with a url is a
// link (pkg/server/legal).
export interface NoticeLine {
  parts: { text: string; url?: string }[];
}

// Answer is the engine's answer to a situation (rules_engine Answer).
export interface Answer {
  allowed: boolean;
  rule?: string;
  reason?: string;
  say?: Msg;
  events?: { kind: string; player: number; card?: string; amount?: number; label?: Msg }[];
  matches?: boolean;
  mismatch?: string[];
}

// AbilityKind is how a card's ability is used (engine AbilityKind);
// 'as' happens off the stack (R-ABIL-41).
export type AbilityKind = 'activated' | 'loot' | 'triggered' | 'as';

// CardAbility is one of a card's abilities, in the engine's order: a
// payload's "ability" is its index (26.9).
export interface CardAbility {
  kind: AbilityKind;
  text: string;
}

// SiteCard is a card as cards() gives it: a character also names its
// starting item (internal/website Card, 26.5), a card its copies in its
// own set (26.7), the deck it is shuffled into (26.8), and its
// abilities (26.9).
export interface SiteCard extends CardInfo {
  startingItem?: string;
  copies?: number;
  deck?: string;
  abilities?: CardAbility[];
}

// abilitiesOf lists a card's abilities of a kind with their index, the
// payload's "ability" (26.9).
export function abilitiesOf(card: SiteCard | undefined, kind: AbilityKind): { index: number; text: string }[] {
  return (card?.abilities ?? []).flatMap((a, index) => (a.kind === kind ? [{ index, text: a.text }] : []));
}

// Loaded is what the page reads from the engine once, at start.
export interface Loaded {
  engine: Engine;
  version: { app: string; engine: string };
  cards: SiteCard[];
  notice: NoticeLine[];
}

// LoadError says why the engine did not load: an old browser, or a
// failed download or start (message, for the page to show).
export class LoadError extends Error {
  constructor(
    readonly reason: 'no_decompression' | 'failed',
    message: string,
  ) {
    super(message);
  }
}

declare global {
  // Go is defined by wasm_exec.js.
  var Go: (new () => { importObject: WebAssembly.Imports; run(instance: WebAssembly.Instance): Promise<void> }) | undefined;
  var fourSouls: Engine | undefined;
}

function script(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => {
      resolve();
    };
    el.onerror = () => {
      reject(new Error(`${src} did not load`));
    };
    document.head.append(el);
  });
}

// unpacked is the stream unpacked when it is still gzip (its first two
// bytes are 1f 8b); a stream the browser already unpacked stays as is.
async function unpacked(body: ReadableStream<Uint8Array<ArrayBuffer>>): Promise<ReadableStream<Uint8Array<ArrayBuffer>>> {
  const reader = body.getReader();
  const head = (await reader.read()).value;
  const all = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(out) {
      if (head) {
        out.enqueue(head);
      }
    },
    async pull(out) {
      const next = await reader.read();
      if (next.done) {
        out.close();
      } else {
        out.enqueue(next.value);
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  const gzip = head?.[0] === 0x1f && head[1] === 0x8b;
  return gzip ? all.pipeThrough(new DecompressionStream('gzip')) : all;
}

// parse reads a function's JSON answer; {"error"} throws.
function parse(json: string): unknown {
  const v: unknown = JSON.parse(json);
  if (v !== null && typeof v === 'object' && 'error' in v && typeof v.error === 'string') {
    throw new Error(v.error);
  }
  return v;
}

// Checked is what check() answered: the engine's answer, or its error.
export type Checked = { answer: Answer } | { error: string };

// checkPayload asks the engine for a payload's answer; an engine error
// comes back as the error, never as an exception.
export function checkPayload(engine: Engine, payload: string): Checked {
  try {
    return { answer: parse(engine.check(payload)) as Answer };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

// StackEvent is one event of a move, with the rule of its kind
// (internal/website StackEvent); item names a resolved item's kind.
export interface StackEvent {
  kind: string;
  player: number;
  card?: string;
  amount?: number;
  label?: Msg;
  item?: string;
  rule?: string;
}

// StackMoveResult is what one move did; a refusal has its rule.
export interface StackMoveResult {
  allowed: boolean;
  rule?: string;
  reason?: string;
  say?: Msg;
  events?: StackEvent[];
}

// StackAim is what a stack item aims at: a player, a card, or another
// item (its kind, and its card if any).
export interface StackAim {
  player?: number;
  card?: string;
  item?: string;
}

// StackItem is one item on the stack: kind is loot, ability, trigger,
// roll, attack_roll, damage, death, death_penalty or death_step.
export interface StackItem {
  kind: string;
  card?: string;
  owner: number;
  roll?: number;
  label?: Msg;
  text?: string;
  aims?: StackAim[];
}

// StackPlayer is one seat as the judge sees it.
export interface StackPlayer {
  character: string;
  cents: number;
  hp: number;
  damage: number;
  dead?: boolean;
  items?: string[];
  souls?: string[];
  hand?: string[];
}

// StackState is the table after the last move: the stack top first,
// who holds priority, the open question or the roll that waits.
export interface StackState {
  stack: StackItem[];
  priority?: number;
  question?: { player: number; text?: Msg; options: { label: string; say: Msg }[] };
  throw?: number;
  active: number;
  phase: string;
  over?: boolean;
  winners?: number[];
  players: StackPlayer[];
}

// StackAnswer is what stack() answers.
export interface StackAnswer {
  moves: StackMoveResult[];
  state: StackState;
}

// Stacked is what stack() answered: the answer, or the engine's error.
export type Stacked = { answer: StackAnswer } | { error: string };

// stackOf asks the engine for a stack link's data after its moves; an
// engine error comes back as the error, never as an exception.
export function stackOf(engine: Engine, data: string): Stacked {
  try {
    const v = parse(engine.stack(data));
    if (v === null || typeof v !== 'object' || !('state' in v) || !('moves' in v)) {
      return { error: `stack: ${JSON.stringify(v)}` };
    }
    return { answer: v as StackAnswer };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

// numbers reads an answer that is a list of numbers; else it throws.
function numbers(json: string, what: string): number[] {
  const v = parse(json);
  if (!Array.isArray(v) || !v.every((n) => typeof n === 'number')) {
    throw new Error(`${what}: ${json}`);
  }
  return v;
}

// seatHPs is each seat's max HP once the payload's table is set up, as
// the engine counts it: the character's HP and what the cards in play
// add (26.13). An engine error throws.
export function seatHPs(engine: Engine, payload: string): number[] {
  return numbers(engine.hp(payload), 'hp');
}

// monsterHPs is the max HP of the card in each monster slot, in slot
// order, as the engine counts it: its HP and what the cards in play add
// (26.8). An engine error throws.
export function monsterHPs(engine: Engine, payload: string): number[] {
  return numbers(engine.monsterHP(payload), 'monsterHP');
}

// loadEngine downloads and starts the engine. progress gets the bytes
// downloaded and the total (0 when the server does not say).
export async function loadEngine(base: string, progress: (loaded: number, total: number) => void): Promise<Loaded> {
  if (typeof DecompressionStream === 'undefined') {
    throw new LoadError('no_decompression', 'DecompressionStream');
  }
  try {
    await script(`${base}wasm_exec.js`);
    const res = await fetch(`${base}site.wasm.gz`);
    if (!res.ok || !res.body) {
      throw new Error(`site.wasm.gz: HTTP ${String(res.status)}`);
    }
    // A host that sends the file with Content-Encoding: gzip (vite
    // preview does) has the browser unpack it; its length is then not
    // the length the page counts.
    const total = res.headers.get('Content-Encoding') ? 0 : Number(res.headers.get('Content-Length') ?? 0);
    let loaded = 0;
    const counted = res.body.pipeThrough(
      new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform(chunk, out) {
          loaded += chunk.byteLength;
          progress(loaded, total);
          out.enqueue(chunk);
        },
      }),
    );
    const wasm = new Response(await unpacked(counted), { headers: { 'Content-Type': 'application/wasm' } });
    if (!globalThis.Go) {
      throw new Error('wasm_exec.js defined no Go');
    }
    const go = new globalThis.Go();
    const { instance } = await WebAssembly.instantiateStreaming(wasm, go.importObject);
    void go.run(instance);
    const engine = globalThis.fourSouls;
    if (!engine) {
      throw new Error('the engine set no fourSouls');
    }
    const cards = parse(engine.cards()) as SiteCard[];
    // An ability's words are found in these cards' texts (29.11).
    setWordCards(new Map(cards.map((c) => [c.ref, c])));
    return {
      engine,
      version: parse(engine.version()) as Loaded['version'],
      cards,
      notice: parse(engine.notice()) as NoticeLine[],
    };
  } catch (e) {
    throw new LoadError('failed', e instanceof Error ? e.message : String(e));
  }
}
