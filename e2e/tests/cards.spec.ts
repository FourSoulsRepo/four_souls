// Card component (7.4) in the dev-only card gallery.
import { record } from './feed';
import { expect, test } from './fixtures';
import { realAssets, shot } from './shot';
import { outlast } from './turn';
import { cardName, cardSentence, keywordOf, locale, tr, trIn } from './locale';

const gallery = '/?fake&nosplash&screen=cards';

test('cards show their image, or a readable blank card', async ({ page }) => {
  await realAssets(page);
  await page.goto(gallery);
  const hand = page.getByLabel('Hand size');
  // Isaac has an image.
  await expect(hand.getByRole('img', { name: cardName('isaac') }).locator('img')).toBeVisible();
  // The D6's image fails to load: it falls back to its text.
  await expect(hand.getByRole('img', { name: cardName('the_d6') })).toContainText('Eternal Treasure Card');
  // Big Spider has no image: name, stats and reward.
  const spider = hand.getByRole('img', { name: cardName('big_spider') });
  await expect(spider).toContainText('HP 3');
  await expect(spider).toContainText('1x Loot');
  await expect(hand.getByRole('img', { name: tr('deck.face_down.treasure') })).toBeVisible();
  await shot(page, 'cards');
});

test('a face-down card shows its deck back, or a plain back without it', async ({ page }) => {
  // Only the treasure back is there; the loot back fails to load. The
  // loot route goes after the fixture's real assets, so it wins (shot.ts).
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="63" height="88"><rect width="63" height="88" fill="#a70"/></svg>';
  await page.route('**/cardimg/assets/backs/treasure.webp', (route) => route.fulfill({ body: svg, contentType: 'image/svg+xml' }));
  await page.route('**/cardimg/assets/backs/loot.webp', (route) => route.abort());
  await page.goto(gallery);
  const back = page.getByLabel('Hand size').getByRole('img', { name: tr('deck.face_down.treasure') });
  await expect(back.locator('img')).toHaveAttribute('src', '/cardimg/assets/backs/treasure.webp');
  await expect(back.locator('img')).toBeVisible();
  await expect(back).not.toContainText(tr('deck.back.treasure'));
  await expect(page.getByLabel('Hand size').getByRole('img', { name: tr('deck.face_down.loot') })).toHaveText(tr('deck.back.loot'));
});

// A browser sends no click when what was pressed is gone at the release.
// So an image that fails right then, as each does in a build without
// images, must not be what the pointer meets (19.276).
test('a card whose image fails under the press still takes the click', async ({ page }) => {
  let fail: () => void = () => undefined;
  const pressed = new Promise<void>((r) => (fail = r));
  await page.route(/\/cardimg\/.+\.webp$/, async (route) => {
    await pressed;
    await route.abort();
  });
  await page.goto(gallery);
  const d6 = page.getByLabel('Table size').getByRole('img', { name: cardName('the_d6') });
  await expect(d6.locator('img')).toBeAttached();
  await d6.evaluate((el) => {
    el.addEventListener('click', () => el.setAttribute('data-clicked', ''));
  });
  await d6.hover();
  await page.mouse.down();
  fail();
  await expect(d6.locator('img')).toHaveCount(0);
  await page.mouse.up();
  await expect(d6).toHaveAttribute('data-clicked');
});

test('hovering a card zooms it with its full text', async ({ page }) => {
  await page.goto(gallery);
  const zoom = page.getByTestId('card-zoom');
  await page.getByLabel('Table size').getByRole('img', { name: cardName('big_spider') }).hover();
  // Big Spider's effect (b2.json), in the tests' language (29.2).
  await expect(zoom).toContainText(cardSentence('big_spider', 0));
  await shot(page, 'card-zoom');
  await page.getByRole('heading', { name: 'Cards' }).hover();
  await expect(zoom).toBeHidden();
});

test('a long press zooms a card on touch; a tap closes it', async ({ page }) => {
  await page.goto(gallery);
  const zoom = page.getByTestId('card-zoom');
  const d6 = page.getByLabel('Table size').getByRole('img', { name: cardName('the_d6') });
  await d6.dispatchEvent('pointerdown', { pointerType: 'touch', clientX: 100, clientY: 100 });
  // The D6's keyword box (b2.json), in the tests' language (29.13).
  await expect(zoom).toContainText(keywordOf('the_d6', 0).text);
  await zoom.dispatchEvent('pointerdown', { pointerType: 'touch' });
  await expect(zoom).toBeHidden();
  // A short tap does not zoom, not even when its long press would be due.
  const zooms = await record(page, () => window.fourSouls.store.getState().zoom?.ref);
  await d6.dispatchEvent('pointerdown', { pointerType: 'touch', clientX: 100, clientY: 100 });
  await d6.dispatchEvent('pointerup', { pointerType: 'touch' });
  await outlast(page, 600);
  expect(await zooms()).toEqual([]);
});

// The zoom credits who drew the card (CD-14, 20.24). Big Spider's front
// character artist in b2.json is TikaratheMew; its background is
// "Private" and its card back KrystalFlamingo's, so neither shows
// (ADR 027 "Credits" 10.3, 10.4). English credits no translators.
test('the zoom credits the card artist', async ({ page }) => {
  await page.goto(gallery);
  await page.getByLabel('Table size').getByRole('img', { name: cardName('big_spider') }).hover();
  // A language with translators credits them too (CD-06): the artist
  // line is the one that names the artists.
  const credits = page.getByTestId('card-zoom').locator('.card-zoom-credit').filter({ hasText: 'TikaratheMew' });
  await expect(credits).toHaveCount(1);
  await expect(credits).toHaveText(tr('zoom.artists', { names: 'TikaratheMew' }));
  await shot(page, 'card-zoom-artist');
});

// Russian names come from card_db (16.5, LO-02); the interface stays
// English. Big Spider has no image, so its text card shows the name;
// the zoom credits the translators (CD-06).
test('with Russian picked, cards show their Russian names', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'English' }) }).selectOption('ru');
  await page.locator('form button[type=submit]').click();
  await page.goto(gallery);
  const table = page.getByLabel('Table size');
  const spider = table.getByRole('img', { name: 'Большой Паук' });
  await expect(spider).toContainText('Большой Паук');
  await expect(table.getByRole('img', { name: 'Исаак' })).toBeVisible();
  await spider.hover();
  const zoom = page.getByTestId('card-zoom');
  await expect(zoom).toContainText(trIn('ru', 'zoom.translators', { names: 'Alchba, Mitboy, d0m1n1c132, Blacknenko, N-Chance' }));
  // The artist line stays, above the translators (CD-14, 20.24).
  await expect(zoom.locator('.card-zoom-credit').first()).toHaveText(trIn('ru', 'zoom.artists', { names: 'TikaratheMew' }));
  await shot(page, 'card-zoom-ru');
  // A card with no Russian name keeps its English one.
  await expect(table.getByRole('img', { name: 'Soul of Greed' })).toBeVisible();
});

// Russian card text (29.2): with ?textcards every card is a text card,
// as in a public clone, so the zoom shows Isaac's text. The lines are
// b2.json's isaac text.ru and text.en effects (29.1); the icon is drawn.
test('with Russian picked, a text card shows its Russian text', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'English' }) }).selectOption('ru');
  await page.locator('form button[type=submit]').click();
  await page.goto(`${gallery}&textcards`);
  const isaac = page.getByLabel('Table size').getByRole('img', { name: 'Исаак' });
  await expect(isaac).toHaveClass(/blank/);
  await isaac.hover();
  const zoom = page.getByTestId('card-zoom');
  await expect(zoom).toContainText('Разыграй дополнительную карту добычи в этом ходу.');
  await expect(zoom).not.toContainText('Play an additional loot card this turn.');
  await shot(page, 'card-zoom-text-ru');
});

// Card images per language (16.6): the fake Isaac has a Russian test
// image; with Russian picked it shows that one, with English the other.
// Each language is picked first: pages start in the tests' LOCALE.
test('with Russian picked, a card shows its Russian image', async ({ page }) => {
  const isaacArt = (lang: string) => page.getByLabel('Hand size').getByRole('img', { name: lang === 'ru' ? 'Исаак' : 'Isaac' }).locator('img');
  let shown = locale;
  const pick = async (lang: string) => {
    await page.goto('/?fake&nosplash');
    await page.getByRole('button', { name: trIn(shown, 'menu.settings') }).click();
    shown = lang;
    await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'English' }) }).selectOption(lang);
    await page.locator('form button[type=submit]').click();
    await page.goto(gallery);
  };
  await pick('en');
  await expect(isaacArt('en')).toHaveAttribute('src', /Isaac%20art/);
  await pick('ru');
  await expect(isaacArt('ru')).toHaveAttribute('src', /Isaac%20ru/);
  await expect(isaacArt('ru')).toBeVisible();
});
