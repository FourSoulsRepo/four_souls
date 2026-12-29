import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import b2 from '../../pkg/card_db/data/b2.json?raw';
import type { CardInfo, CardText } from './cards';
import { abilityWords, say, setLanguage } from './i18n';
import { likeness, normWords, pieces, setWordCards, shownWords, wordsIn } from './words';

interface DataCard {
  id: string;
  text: Record<string, { effects?: string[] } | undefined>;
}

// The Base Game cards with their texts per language, as Go's cardinfo
// sends them (29.2).
const cards = new Map(
  (JSON.parse(b2) as { cards: DataCard[] }).cards.map((c): [string, CardInfo] => {
    const texts = Object.fromEntries(
      Object.entries(c.text).flatMap(([lang, text]): [string, CardText][] => (text?.effects?.length ? [[lang, { effects: text.effects, footnotes: [] }]] : [])),
    );
    return [c.id, { ref: c.id, set: 'b2', type: '', kind: 'loot', name: c.id, effects: [], footnotes: [], stats: [], rewards: [], image: '', texts }];
  }),
);

beforeEach(() => {
  setWordCards(cards);
});

afterEach(() => {
  setWordCards(new Map());
  setLanguage('en');
});

describe('normWords', () => {
  it('reads icons, stats and die faces as the engine writes them', () => {
    // guppys_paw: the engine's words and the card's text.en line.
    expect(normWords('↷: Pay 1 HP. If you do, choose a player.')).toBe(normWords('{Tap Effect}Pay 1{HP}. If you do, choose a player.'));
    expect(normWords('Each time a player rolls a 2,')).toBe(normWords('Each time a player rolls a ❷,'));
    expect(normWords('rolls a ➄')).toBe('rolls a 5');
  });
});

describe('shownWords', () => {
  it('writes a card line as the engine writes its words', () => {
    expect(shownWords('{Tap Effect}Заплати 1{HP}.')).toBe('↷: Заплати 1 HP.');
    expect(shownWords('{Paid Effect}Уничтожь 2 предмета:\nукради')).toBe('Уничтожь 2 предмета: укради');
    expect(shownWords('{Curse Effect}Когда игрок выбрасывает ➄,')).toBe('Когда игрок выбрасывает 5,');
  });
});

describe('pieces', () => {
  it('splits at line breaks, sentences and a lead-in dash', () => {
    expect(pieces('Roll-\n1-2: Loot 1.')).toEqual(['Roll-', '1-2: Loot 1.']);
    expect(pieces('If you do, choose one- Kill a player. Destroy an item.')).toEqual(['If you do, choose one-', 'Kill a player.', 'Destroy an item.']);
  });
});

describe('likeness', () => {
  it('is 1 for the same words and lower for fewer shared ones', () => {
    expect(likeness('a b c', 'a b c')).toBe(1);
    expect(likeness('a b c d', 'a x c d')).toBe(0.75);
  });
});

describe('wordsIn', () => {
  it('gives a whole ability in the card text of the language', () => {
    // b2.json isaac text.ru.effects[0], as the engine writes ↷.
    expect(wordsIn('↷: Play an additional loot card this turn.', 'ru', 'isaac')).toBe('↷: Разыграй дополнительную карту добычи в этом ходу.');
    // b2.json guppys_paw text.ru.effects[0].
    expect(wordsIn('↷: Pay 1 HP. If you do, choose a player. Prevent the next instance of up to 2 damage they would take this turn.', 'ru', 'guppys_paw')).toBe(
      '↷: Заплати 1 HP. Если ты сделал это, выбери игрока. Предотврати до 2 следующего урона, которые он должен получить за раз в этом ходу.',
    );
    // b2.json charged_baby text.ru.effects[0]: its ❷ in the engine's digits.
    expect(wordsIn('Each time a player rolls a 2, you may recharge an item.', 'ru', 'charged_baby')).toBe('Когда игрок выбрасывает 2, ты можешь перезарядить предмет.');
  });

  it("gives a roll's start and result lines (15.22)", () => {
    // b2.json pills text.ru.effects: "Брось кубик-\n1-2: …", "3-4: …".
    expect(wordsIn('Roll.', 'ru', 'pills')).toBe('Брось кубик.');
    expect(wordsIn('1-2: Loot 1.', 'ru', 'pills')).toBe('1-2: Возьми 1 добычу.');
    expect(wordsIn('3-4: Loot 3.', 'ru', 'pills')).toBe('3-4: Возьми 3 добычи.');
  });

  it("gives a mode's words and a later sentence of a line", () => {
    // b2.json chaos_card text.ru.effects[0], after "выбери одно-".
    expect(wordsIn('Kill a player or monster.', 'ru', 'chaos_card')).toBe('Убей игрока или монстра.');
    expect(wordsIn('Destroy an item or soul.', 'ru', 'chaos_card')).toBe('Уничтожь предмет или душу.');
    // b2.json host_hat text.ru.effects[0], its second sentence.
    expect(wordsIn('When you prevent damage this way, deal 1 damage to another player.', 'ru', 'host_hat')).toBe(
      'Когда ты предотвратил урон таким образом, нанеси 1 урона другому игроку.',
    );
  });

  it("takes the card's own words for a reworded ability", () => {
    // The engine says "the deck"; b2.json the_compass prints "the loot deck".
    const words = 'At the end of your turn, look at the top 4 cards of the deck. Put them back in any order.';
    expect(wordsIn(words, 'ru', 'the_compass')).toBe('В конце своего хода посмотри 4 верхние карты колоды добычи. Положи их обратно в любом порядке.');
    expect(wordsIn(words, 'ru', 'the_map')).toBe('В конце своего хода посмотри 4 верхние карты колоды монстров. Положи их обратно в любом порядке.');
    // Without the card, three cards are alike: none is picked.
    expect(wordsIn(words, 'ru')).toBeUndefined();
  });

  it('finds a roll result of X. Wheel of Fortune (19.292)', () => {
    // b2.json x_wheel_of_fortune: the printed "3: Loot 3." and its text.ru line.
    expect(wordsIn('3: Loot 3.', 'ru', 'x_wheel_of_fortune')).toBe('3: Возьми 3 добычи.');
  });

  it('finds the same words on any card without its card', () => {
    // Every b2 character prints this line (b2.json text.ru.effects[0]).
    expect(wordsIn('↷: Play an additional loot card this turn.', 'ru')).toBe('↷: Разыграй дополнительную карту добычи в этом ходу.');
  });

  it('leaves words the card does not print, English, and unknown cards', () => {
    // book_of_belial's modes are the engine's own words, not the card's.
    expect(wordsIn('Add 1 to a roll.', 'ru', 'book_of_belial')).toBeUndefined();
    expect(wordsIn('↷: Play an additional loot card this turn.', 'en', 'isaac')).toBeUndefined();
    expect(wordsIn('↷: Play an additional loot card this turn.', 'de', 'isaac')).toBeUndefined();
    expect(wordsIn('Gain 1¢.', 'ru', 'no_such_card')).toBeUndefined();
  });
});

describe('abilityWords', () => {
  it('shows the words in the chosen language, English as the fallback', () => {
    const words = '↷: Play an additional loot card this turn.';
    expect(abilityWords(words, 'isaac')).toBe(words);
    setLanguage('ru');
    // b2.json isaac text.ru.effects[0].
    expect(abilityWords(words, 'isaac')).toBe('↷: Разыграй дополнительную карту добычи в этом ходу.');
    // Book of Belial's modes are printed nowhere: their own lines (ru.json words.*).
    expect(abilityWords('Add 1 to a roll.', 'book_of_belial')).toBe('Прибавь 1 к броску.');
    expect(abilityWords('Subtract 1 from a roll.', 'book_of_belial')).toBe('Отними 1 от броска.');
    expect(abilityWords('When you take that damage, search the treasure deck for a guppy item, gain it, then shuffle the treasure deck.', 'devil_deal')).toBe(
      'Когда ты получаешь этот урон, найди в колоде сокровищ предмет Гаппи и получи его, затем перемешай колоду сокровищ.',
    );
    // The engine's words for a result with no line (view.go, rollResultText).
    expect(abilityWords('5: Nothing happens.')).toBe('5: Ничего не происходит.');
  });

  it('shows the words of a server line in the chosen language', () => {
    setLanguage('ru');
    const names = { card: (ref: string) => ref, player: (p: number) => String(p) };
    const text = '↷: Play an additional loot card this turn.';
    // b2.json isaac text.ru.effects[0]; event.words and ask.words are
    // "{text}" in every language, ask.ability names the card first.
    expect(say({ key: 'event.words', args: { text } }, names, 'isaac')).toBe('↷: Разыграй дополнительную карту добычи в этом ходу.');
    expect(say({ key: 'ask.words', args: { text: 'Kill a player or monster.' } }, names)).toBe('Убей игрока или монстра.');
    expect(say({ key: 'ask.ability', args: { card: { card: 'host_hat' }, text: 'When you prevent damage this way, deal 1 damage to another player.' } }, names)).toContain(
      'Когда ты предотвратил урон таким образом, нанеси 1 урона другому игроку.',
    );
  });
});
