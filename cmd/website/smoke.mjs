// Smoke test of the rules website's .wasm (12.1): loads site.wasm.gz the
// way the page will, then calls every exported function. mise run site runs it.
//
// Usage: node cmd/website/smoke.mjs <wasm_exec.js> <site.wasm.gz> [images]
// With "images" (TAGS=cardimages mise run site), b2 cards must have thumbnails.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const [execJS, wasmGz, images] = process.argv.slice(2);
if (!execJS || !wasmGz || (images && images !== 'images')) {
  console.error('usage: node smoke.mjs <wasm_exec.js> <site.wasm.gz> [images]');
  process.exit(2);
}

// The same payloads as internal/website's Go test.
const testdata = join(dirname(fileURLToPath(import.meta.url)), '../../internal/website/testdata');
const payload = (name) => readFileSync(join(testdata, name), 'utf8');

await import(pathToFileURL(execJS).href);
const go = new globalThis.Go();
const { instance } = await WebAssembly.instantiate(gunzipSync(readFileSync(wasmGz)), go.importObject);
void go.run(instance);
const api = globalThis.fourSouls;
assert.ok(api, 'globalThis.fourSouls is not set');

const version = JSON.parse(api.version());
assert.match(version.engine, /^\d+\.\d+\.\d+$/);

const sets = JSON.parse(api.sets());
assert.ok(sets.includes('b2'), `sets: ${sets}`);

const cards = JSON.parse(api.cards());
assert.ok(Array.isArray(cards) && cards.length > 0, `cards: ${JSON.stringify(cards).slice(0, 200)}`);
assert.ok(cards.every((c) => sets.includes(c.set) && Object.keys(c.images).length === 0));

// Thumbnails (ADR 038): image paths only in a build with images; read one.
const withImage = cards.filter((c) => c.image !== '');
if (images) {
  assert.ok(withImage.some((c) => c.set === 'b2'), 'no b2 card has a thumbnail');
} else {
  assert.equal(withImage.length, 0, `cards with images: ${withImage.map((c) => c.ref).join(' ')}`);
}
if (withImage.length > 0) {
  const thumb = api.image(withImage[0].image);
  assert.ok(thumb instanceof Uint8Array, `image(${withImage[0].image}): ${thumb}`);
  const head = Buffer.from(thumb).toString('latin1', 0, 12);
  assert.ok(head.startsWith('RIFF') && head.slice(8) === 'WEBP', `${withImage[0].image} is no WebP`);
}
assert.equal(api.image('b2/no-such-card.webp'), null);
assert.equal(api.image('../go.mod'), null);
assert.equal(api.image(), null);

const notice = JSON.parse(api.notice());
assert.ok(notice.length > 0 && notice[0].parts.length > 0);

const refused = JSON.parse(api.check(payload('loot-needs-a-loot-play.json')));
assert.equal(refused.allowed, false);
assert.equal(refused.rule, 'R-CARD-08');
assert.ok(refused.say?.key, `refusal without a message key: ${JSON.stringify(refused)}`);
assert.equal(refused.matches, true);

const allowed = JSON.parse(api.check(payload('penny-gives-a-cent.json')));
assert.equal(allowed.allowed, true);
assert.equal(allowed.matches, true, JSON.stringify(allowed.mismatch));
assert.ok(allowed.events.length > 0);

// Steps (24.4): the answer is the first refused step's.
const steps = JSON.parse(api.check(payload('steps-third-penny-refused.json')));
assert.equal(steps.allowed, false);
assert.equal(steps.rule, 'R-CARD-08');
assert.equal(steps.matches, true, JSON.stringify(steps.mismatch));

assert.ok(JSON.parse(api.check('not json')).error);
assert.ok(JSON.parse(api.check()).error);

// HP with items (26.13): Isaac's HP stat is 2, Breakfast says "+1{HP}".
const hp = JSON.parse(api.hp(JSON.stringify({ sets: ['b2'], setup: { players: [{ character: 'isaac', items: ['breakfast'] }, { character: 'maggy' }] } })));
assert.deepEqual(hp, [3, 2]);
assert.ok(JSON.parse(api.hp('not json')).error);
assert.ok(JSON.parse(api.hp()).error);

// Monster HP (26.8): Fly's HP stat is 1, Big Spider's 3 (b2.json);
// Red Champions (r.json) says "Monsters have +1{HP}".
const players = [{ character: 'isaac' }, { character: 'maggy' }];
assert.deepEqual(JSON.parse(api.monsterHP(JSON.stringify({ sets: ['b2'], setup: { players, monsters: ['fly', 'big_spider'] } }))), [1, 3]);
assert.deepEqual(JSON.parse(api.monsterHP(JSON.stringify({ sets: ['b2', 'r'], setup: { players, monsters: ['fly'], rooms: ['red_champions'] } }))), [2]);
assert.ok(JSON.parse(api.monsterHP('not json')).error);
assert.ok(JSON.parse(api.monsterHP()).error);
assert.ok(cards.some((c) => c.ref === 'fly' && c.deck === 'monster'));
// Abilities (26.9): Lucky Foot's one ↷ ability.
assert.ok(cards.some((c) => c.ref === 'lucky_foot' && c.abilities?.length === 1 && c.abilities[0].kind === 'activated'));

// Step by step (26.10, ADR 039): the stacked example, one move at a time.
const stacked = JSON.parse(payload('stacked-bomb-and-lucky-foot.json'));
const start = JSON.parse(api.stack(JSON.stringify({ payload: stacked, moves: [] })));
assert.deepEqual(
  start.state.stack.map((it) => it.kind),
  ['ability', 'loot', 'roll'],
  JSON.stringify(start),
);
assert.equal(start.state.priority, 0);
const asked = JSON.parse(api.stack(JSON.stringify({ payload: stacked, moves: [{ kind: 'resolve' }] })));
assert.ok(asked.state.question?.options.some((o) => o.label === '2'), JSON.stringify(asked.state));
assert.ok(asked.moves[0].events.some((e) => e.rule === 'R-PRIO-05'));
assert.match(JSON.parse(api.stack(JSON.stringify({ payload: stacked, moves: [{ kind: 'throw' }] }))).error, /move 1 \(throw\)/);
assert.ok(JSON.parse(api.stack('not json')).error);
assert.ok(JSON.parse(api.stack()).error);

console.log(`site.wasm: engine ${version.engine}, ${cards.length} cards, ${withImage.length} thumbnails, sets ${sets.join(' ')}: ok`);
process.exit(0);
