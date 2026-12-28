// Finds each value of Go's contract file in the client (FR-79, 37.12).
// contract.json lists the enum numbers, names and codes that this app
// writes by hand; the Go test TestContract keeps it as the Go code is.
// A value the client does not use is in `unused`, with why.
//
// Where a value has a name here (IntentKind, Purpose), the name and the
// number must match. A plain string is found by what it is compared with:
// `x.code === 'refused'`, `case 'death':` in a switch over e.text.
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ActionKind, choiceTitle, IntentKind, PromptKind, Purpose } from './actions';
import contract from './contract.json';
import { historyKinds, stepName } from './history';
import { teamSeats } from './hostSetup';
import { t } from './i18n';
import { Deck, defaultPort, plainNames, protocolVersion, Role } from './protocol';
import { StackKind } from './stack';

const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.ts', '!./**/*.d.ts', '!./site/**', '!./fakeBridge.ts', '!./fakeReplay.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const decks = ['loot deck', 'monster deck', 'room deck', 'treasure deck'];

// because gives several values of one group the same reason.
function because(why: string, group: string, names: string[]): Record<string, string> {
  const sep = group === '' ? '' : /^[A-Z]/.test(group) ? '.' : ': ';
  return Object.fromEntries(names.map((n) => [`${group}${sep}${n}`, why]));
}

// unused lists the values the client does not have, with why. Names are
// as values() gives them: "Role.RoleRoom", "ErrPaused", "died: item";
// "stole: …" is an event whose text is made while the game runs. A
// value the client should have, but has not yet, names its sub-step.
const unused: Record<string, string> = {
  // Gaps of the client.
  'ChoicePurpose.ChooseRecharge': '37.9 (FR-77): Curse of Fatigue\'s question says only "Choose"',
  'Step.StepRoom': '37.9 (FR-77): the turn badge has no name for it',
  'gained_soul: became': '37.9 (FR-75): told as gaining a soul, against Q-60',
  'discarded: outside the game': '37.9 (FR-76): the card flies to a discard pile',
  ...because('found in 37.12, no sub-step yet: told to the others as "keeps the top loot card on top" (Sack Head, XII. The Hanged Man)', 'top_choice', ['room deck top', 'room deck bottom']),
  ...because('found in 37.12, no sub-step yet: the outcome of a replacement order shows no line for it', 'ActionKind', ['ActGainTreasure', 'ActLoot', 'ActBecomeSoul', 'ActDiscardObject']),

  ...because('not in the outcome of a replacement order, the only place that shows actions', 'ActionKind', [
    'ActAsk',
    'ActChooseDie',
    'ActChooseFirstPlayer',
    'ActDeactivateTaps',
    'ActFinishEvent',
    'ActGiveCurse',
    'ActLoseCents',
    'ActPassCurse',
    'ActPenaltyDone',
    'ActPenaltyItem',
    'ActPenaltyLoot',
    'ActPlayLootFree',
    'ActRefillSlots',
    'ActRewardsDone',
    'ActStealCents',
    'ActThrow',
    'ActTurnTriggers',
  ]),
  ...because('its prompt carries its own question', 'ChoicePurpose', [
    'ChooseCopyAbility',
    'ChooseCounters',
    'ChooseDamageOrder',
    'ChooseDie',
    'ChooseOrder',
    'ChoosePassCurse',
    'ChooseRedirect',
    'ChooseRoom',
  ]),
  'Role.RoleRoom': 'a room is known by its slot; the client asks no card for this role',
  ...because('the client does not read the kind of a stack item\'s chosen target', 'TargetKind', [
    'TargetCurse',
    'TargetDiceRoll',
    'TargetItem',
    'TargetItemOrSoul',
    'TargetMonster',
    'TargetMonsterOrPlayer',
    'TargetOtherPlayer',
    'TargetPlayer',
    'TargetStackAbility',
    'TargetStackTrigger',
    'TargetYourHandCard',
    'TargetYourItem',
  ]),

  ...because('the client shows the text that comes with the error', '', [
    'ErrAtTable',
    'ErrBadCard',
    'ErrBadMessage',
    'ErrBadName',
    'ErrBadSetup',
    'ErrInternal',
    'ErrMissingSets',
    'ErrNoGame',
    'ErrNoHello',
    'ErrNoSave',
    'ErrNotHost',
    'ErrNotInSave',
    'ErrNotYourTurn',
    'ErrPassword',
    'ErrPaused',
    'ErrRollback',
    'ErrRoomFull',
    'ErrSaveVersion',
    'ErrStarted',
  ]),
  ...because('the server checks it; the client has no such limit', '', ['MaxClientMessage', 'MaxDice', 'MaxName', 'MaxServerName', 'MaxSets']),
  IdleEmpty: 'idleText: the words for any other reason',
  PresentCents: 'presentKind: the words for any other kind',
  TypeBan: 'the app has no ban screen',
  TypeList: 'the server sends the games without being asked',

  ...because('the card or the player shows the new number; only "damage taken" has a history line', 'boosted', [
    '2 or 3 becomes 1',
    'ATK',
    'DC',
    'DC of attacked monsters',
    'DC when attacked',
    'HP',
    'attack roll',
    'attack tax',
    'attacks',
    'cheaper $ abilities',
    'choose attacks',
    'death ward',
    'double loot',
    'double rewards',
    'eternal',
    'lock',
    'lock this turn',
    'loot plays',
    'loot step',
    'max hand size',
    'next attack roll',
    'no character recharge',
    'no forced loss',
    'no souls',
    'one ability',
    'one loot',
    'penalty item given',
    'price',
    'purchases',
    'recharge limit',
    'revealed hand',
    'roll',
    'two dice, left chooses',
    'used',
  ]),
  ...because('the card\'s type says which deck', 'card_revealed', decks),
  ...because('the card\'s type says which discard', 'discarded', decks),
  ...because('playback reads the deck\'s name out of the text', 'deck_bottom', decks),
  ...because('a reorder out of sight', 'deck_order', decks),
  ...because('no effect and no history line: the deck sizes show it', 'moved_to_deck', [...decks, ...decks.map((d) => `${d} bottom`)]),
  'shuffled: loot deck': 'shuffleText: the words for any other deck',
  'top_choice: loot deck top': 'topChoiceText: the words for any other text',
  'counters: level': 'the card shows its counters; only trick counters have a history line',
  'damage_pending: combat': 'the stack item says it is an attack',
  ...because('never sent: only object_died has a text', 'died', ['item', 'room']),
  ...because('the history line names the card', 'object_died', ['item', 'room']),
  'gained_treasure: searched': 'told and shown as any treasure from the deck',
  'paid: HP': 'the buy or the ability names what was paid for',
  ...because('the "prevented" popup shows; no history line', 'prevented', ['discard', 'lose cents']),
  'rewards_changed: add cents': 'the words for any other text',
  'roll_resolved: attack': 'the roll\'s stack item says it is an attack',
  'shielded: cap': 'the shield shows among the player\'s effects',

  // Texts made while the game runs.
  'abilities_gained: …': 'a card; the history names it',
  'activated: …': 'the ability\'s words; its stack item shows them',
  'counters: …': 'a counter\'s name; the history reads "trick"',
  'first_roll_tied: …': 'the tied seats; tieText reads them',
  ...because('a present\'s kind (PresentCents and so on); presentName reads it', '', ['forgone: …', 'present_counters: …', 'present_destroyed: …', 'present_given: …']),
  'gave_card: …': 'the giver\'s seat; the history reads it',
  'moved_to_deck: …': '"under" and a card; the view\'s under list shows it',
  'player_counters: …': 'a counter\'s name; the history reads "fear"',
  'replaced: …': 'the replacement\'s words; the results have their own lines',
  'stole: …': 'the robbed player\'s seat; history and playback read it',
};

const files = new Map(
  Object.entries(sources).map(([path, text]) => [
    path,
    ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
  ]),
);

function file(path: string): ts.SourceFile {
  const f = files.get(path);
  if (!f) throw new Error(`${path} is gone; contract.test.ts reads it`);
  return f;
}

function each(root: ts.Node, visit: (n: ts.Node) => void) {
  visit(root);
  root.forEachChild((c) => {
    each(c, visit);
  });
}

// functions and strings are the functions and the string constants
// declared at the top of the app's files, by name.
const functions = new Map<string, ts.Node>();
const strings = new Map<string, string>();
for (const f of files.values()) {
  for (const s of f.statements) {
    if (ts.isFunctionDeclaration(s) && s.name) functions.set(s.name.text, s);
    if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.initializer && ts.isStringLiteralLike(d.initializer)) strings.set(d.name.text, d.initializer.text);
      }
    }
  }
}

function stringOf(n: ts.Expression): string | undefined {
  return ts.isStringLiteralLike(n) ? n.text : ts.isIdentifier(n) ? strings.get(n.text) : undefined;
}

// named: n is the variable or the field called name.
function named(n: ts.Expression, name: string): boolean {
  return ts.isIdentifier(n) ? n.text === name : ts.isPropertyAccessExpression(n) && n.name.text === name;
}

const equals = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken]);

// compared lists the strings that code under root compares name with.
function compared(root: ts.Node, name: string): Set<string> {
  const out = new Set<string>();
  const add = (n: ts.Expression) => {
    const s = stringOf(n);
    if (s !== undefined) out.add(s);
  };
  each(root, (n) => {
    if (ts.isBinaryExpression(n) && equals.has(n.operatorToken.kind) && named(n.left, name)) add(n.right);
    if (ts.isCaseClause(n) && named(n.parent.parent.expression, name)) add(n.expression);
  });
  return out;
}

const comparedIn = (name: string, ...paths: string[]) => new Set(paths.flatMap((p) => [...compared(file(p), name)]));

// sent lists the message types the store sends: send('join', …).
function sent(): Set<string> {
  const out = new Set<string>();
  each(file('./store.ts'), (n) => {
    const type = ts.isCallExpression(n) && named(n.expression, 'send') ? n.arguments[0] : undefined;
    if (type && ts.isStringLiteralLike(type)) out.add(type.text);
  });
  return out;
}

// union lists the strings a type of protocol.ts allows: a type's name,
// or a field ("Setup.phase").
function union(path: string): Set<string> {
  const [name, field] = path.split('.');
  const out = new Set<string>();
  const literals = (type: ts.Node | undefined) => {
    if (type) {
      each(type, (n) => {
        if (ts.isLiteralTypeNode(n) && ts.isStringLiteral(n.literal)) out.add(n.literal.text);
      });
    }
  };
  for (const s of file('./protocol.ts').statements) {
    if (ts.isTypeAliasDeclaration(s) && s.name.text === name) literals(s.type);
    if (ts.isInterfaceDeclaration(s) && s.name.text === name) {
      for (const m of s.members) {
        if (ts.isPropertySignature(m) && ts.isIdentifier(m.name) && m.name.text === field) literals(m.type);
      }
    }
  }
  return out;
}

// eventFiles are the files that read an event's text.
const eventFiles = ['./history.ts', './playback.ts', './dice.ts'];

// textsRead lists the codes the client compares e.text with where it
// handles an event of that kind: in its case, in a condition that names
// the kind, and in the functions called there.
function textsRead(kind: string): Set<string> {
  const out = new Set<string>();
  const seen = new Set<ts.Node>();
  const read = (root: ts.Node) => {
    if (seen.has(root)) return;
    seen.add(root);
    for (const s of compared(root, 'text')) out.add(s);
    each(root, (n) => {
      const f = ts.isCallExpression(n) && ts.isIdentifier(n.expression) ? functions.get(n.expression.text) : undefined;
      if (f && eventFiles.some((path) => f.getSourceFile() === files.get(path))) read(f);
    });
  };
  for (const path of eventFiles) {
    each(file(path), (n) => {
      if (ts.isCaseClause(n) && named(n.parent.parent.expression, 'kind') && stringOf(n.expression) === kind) {
        // An empty case shares the statements of the next one.
        const body = n.parent.clauses.slice(n.parent.clauses.indexOf(n)).find((c) => c.statements.length > 0);
        if (body) read(body);
      }
      if (ts.isBinaryExpression(n) && equals.has(n.operatorToken.kind) && named(n.left, 'kind') && stringOf(n.right) === kind) {
        let whole: ts.Node = n;
        while (ts.isBinaryExpression(whole.parent)) whole = whole.parent;
        read(whole);
      }
    });
  }
  return out;
}

// key is the client's name for a Go constant: IntentEndTurn is endTurn.
function key(name: string, prefix: string): string {
  const short = name.startsWith(prefix) ? name.slice(prefix.length) : name;
  return short.charAt(0).toLowerCase() + short.slice(1);
}

// enums are the client's own tables of Go numbers.
const enums = new Map<string, { go: Record<string, number>; client: Record<string, number>; key: (name: string) => string }>(Object.entries({
  ActionKind: { go: contract.enums.ActionKind, client: ActionKind, key: (n: string) => key(n, 'Act') },
  ChoicePurpose: { go: contract.enums.ChoicePurpose, client: Purpose, key: (n: string) => key(n, 'Choose') },
  DeckKind: { go: contract.enums.DeckKind, client: Deck, key: (n: string) => key(n, '').replace(/Deck$/, '') },
  IntentKind: { go: contract.enums.IntentKind, client: IntentKind, key: (n: string) => key(n, 'Intent') },
  PromptKind: { go: contract.enums.PromptKind, client: PromptKind, key: (n: string) => key(n, 'Prompt') },
  Role: { go: contract.enums.Role, client: Role, key: (n: string) => key(n, 'Role') },
  StackKind: { go: contract.enums.StackKind, client: StackKind, key: (n: string) => key(n, 'Stack') },
}));

// steps and titles are the numbers with words of their own but no name
// in a table: a step in stepName, a purpose in purposeTitle.
const steps = new Map(Object.entries({
  StepRecharge: t('turn_badge.step.recharge'),
  StepStartTriggers: t('turn_badge.step.start'),
  StepLoot: t('turn_badge.step.loot'),
  StepLootWindow: t('turn_badge.step.loot'),
  StepAction: t('turn_badge.step.action'),
  StepEndTriggers: t('turn_badge.step.end'),
  StepHandSize: t('turn_badge.step.hand_size'),
  StepCleanup: t('turn_badge.step.cleanup'),
}));
const titles = new Map(Object.entries({
  ChooseReplacement: t('choice.title.replacement'),
  ChooseCursed: t('choice.title.curse'),
  ChooseLowest: t('choice.title.bottom'),
}));

// protocolStrings are where the client has the strings of the protocol
// and of the challenges, by the start of their Go name.
const protocolStrings: [prefix: string, client: Set<string>][] = [
  ['Bot', comparedIn('level', './lobby.ts')],
  ['Err', comparedIn('code', './protocol.ts', './hello.ts')],
  ['Idle', comparedIn('reason', './reconnect.ts')],
  ['Notice', comparedIn('kind', './reconnect.ts')],
  ['Phase', union('Setup.phase')],
  ['Pick', union('Options.picking')],
  ['Role', union('Hello.role')],
  ['Rollback', union('RollbackMode')],
  ['Teams', union('TeamMode')],
  ['Type', new Set([...sent(), ...comparedIn('type', './lobby.ts', './store.ts', './hello.ts')])],
  ['Vote', union('RollbackEnd.why')],
  ['Difficulty', union('Difficulty')],
  ['Present', comparedIn('kind', './challenge.ts')],
];
const protocolNumbers = new Map(Object.entries({
  Version: protocolVersion,
  DefaultPort: defaultPort,
  TeamSeats: teamSeats,
  MaxPassword: Number(/maxLength=\{(\d+)\}/.exec(file('./screens/HostScreen.tsx').text)?.[1]),
}));

// values are all the values of the contract file: their names in this
// test, and whether the client has each.
function values(): Map<string, boolean> {
  const out = new Map<string, boolean>();
  for (const [group, list] of Object.entries(contract.enums)) {
    for (const [name, value] of Object.entries(list)) {
      const e = enums.get(group);
      let found = e !== undefined && Object.entries(e.client).some(([k, v]) => k === e.key(name) && v === value);
      if (group === 'EventKind') found = String(value) in historyKinds;
      if (group === 'Step') found = steps.has(name) ? stepName(Number(value)) === steps.get(name) : stepName(Number(value)) !== '';
      if (group === 'ChoicePurpose' && titles.has(name)) found = choiceTitle({ kind: PromptKind.choose, player: 0, purpose: Number(value) }, plainNames) === titles.get(name);
      out.set(`${group}.${name}`, found);
    }
  }
  for (const [name, value] of Object.entries({ ...contract.protocol, ...contract.challenge })) {
    const client = protocolStrings.find(([prefix]) => name.startsWith(prefix))?.[1];
    out.set(name, typeof value === 'number' ? protocolNumbers.get(name) === value : (client?.has(value) ?? false));
  }
  for (const [field, list] of Object.entries(contract.fields)) {
    const client = union(field.replace('StatSourceView', 'StatSource').replace(/\.\w/, (c) => c.toLowerCase()));
    for (const value of list) out.set(`${field} ${value}`, client.has(value));
  }
  for (const [kind, list] of Object.entries(contract.texts)) {
    const client = textsRead(kind);
    for (const text of list) out.set(`${kind}: ${text}`, client.has(text));
  }
  for (const kind of contract.open_texts) out.set(`${kind}: …`, false);
  return out;
}

describe('the contract with Go', () => {
  const all = values();

  it('the client has every value Go sends, or lists why not', () => {
    const missing = [...all].filter(([name, found]) => !found && !(name in unused)).map(([name]) => name);
    expect(missing, 'give these the same name and value in the client, or list them in unused with a reason').toEqual([]);
  });

  it('lists only values that Go has and the client does not', () => {
    const stale = Object.keys(unused).filter((name) => all.get(name) !== false);
    expect(stale, 'drop these from unused').toEqual([]);
  });

  it('the client names no number that Go lacks', () => {
    const gone = [...enums].flatMap(([group, e]) => {
      const names = new Set(Object.keys(e.go).map(e.key));
      return Object.keys(e.client).flatMap((n) => (names.has(n) ? [] : [`${group}.${n}`]));
    });
    expect(gone, 'Go renamed or removed these').toEqual([]);
  });
});
