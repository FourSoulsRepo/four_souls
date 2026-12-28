// The stack of open windows (37.4). The numbers stand for layers of
// layers.css; the elements are stand-ins, as unit tests have no page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextStop, openWindow, reaches, tableBlocked, topWindow } from './modal';

// Fake is an element at a place in the document; focus() moves the
// page's focus, as the browser's does.
class Fake {
  isConnected = true;
  constructor(
    readonly name: string,
    readonly at = 0,
  ) {}
  contains(x: unknown) {
    return x === this;
  }
  compareDocumentPosition(x: Fake) {
    return x.at > this.at ? 4 : 2;
  }
  querySelector() {
    return null;
  }
  focus() {
    page.activeElement = this;
  }
}
const body = new Fake('body');
const page = { activeElement: body, body };

const el = (f: Fake) => f as unknown as HTMLElement;
const show = (f: Fake, z: number, blocks = true) => openWindow({ el: el(f), z, blocks, keys: () => ({}) });

beforeEach(() => {
  page.activeElement = body;
  vi.stubGlobal('document', page);
  vi.stubGlobal('HTMLElement', Fake);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('open windows', () => {
  it('blocks the table while one is open', () => {
    expect(tableBlocked()).toBe(false);
    const close = show(new Fake('choice'), 30);
    expect(tableBlocked()).toBe(true);
    close();
    expect(tableBlocked()).toBe(false);
  });

  it('lets the table work under a window that does not block it', () => {
    const close = show(new Fake('vote'), 85, false);
    expect(tableBlocked()).toBe(false);
    expect(page.activeElement).toBe(body);
    close();
  });

  it('gives the keyboard to the highest layer, whichever opened last', () => {
    const menu = new Fake('game menu');
    const closeMenu = show(menu, 125);
    const closeChoice = show(new Fake('choice'), 30);
    expect(topWindow()?.el).toBe(menu);
    expect(page.activeElement).toBe(menu);
    closeChoice();
    closeMenu();
  });

  it('breaks a tie by the later element, which is drawn on top', () => {
    const late = new Fake('notice', 2);
    const closeLate = show(late, 90);
    const closeEarly = show(new Fake('pause', 1), 90);
    expect(topWindow()?.el).toBe(late);
    closeEarly();
    closeLate();
  });

  it('gives the focus back to where it was', () => {
    const button = new Fake('button');
    button.focus();
    const close = show(new Fake('dialog'), 90);
    close();
    expect(page.activeElement).toBe(button);
  });

  it('moves the focus to the window under a closed one', () => {
    const choice = new Fake('choice');
    const closeChoice = show(choice, 30);
    const closeNotice = show(new Fake('notice'), 90);
    closeNotice();
    expect(page.activeElement).toBe(choice);
    closeChoice();
  });

  it('leaves the focus where the player put it since', () => {
    const button = new Fake('button');
    button.focus();
    const close = show(new Fake('look'), 50);
    const other = new Fake('other');
    other.focus();
    close();
    expect(page.activeElement).toBe(other);
  });

  it('knows a window over the top one from the table under it', () => {
    const look = new Fake('look');
    const vote = new Fake('vote');
    const closeVote = show(vote, 85, false);
    const closeLook = show(look, 50);
    const top = topWindow();
    expect(top?.el).toBe(look);
    if (top) {
      expect(reaches(top, el(look))).toBe('top');
      expect(reaches(top, el(vote))).toBe('over');
      expect(reaches(top, el(new Fake('table')))).toBe('under');
    }
    closeLook();
    closeVote();
  });
});

describe('nextStop', () => {
  it.each([
    [3, 0, false, 1],
    [3, 2, false, 0],
    [3, 0, true, 2],
    [3, 1, true, 0],
    [3, -1, false, 0],
    [3, -1, true, 2],
    [1, 0, false, 0],
    [0, -1, false, -1],
  ])('of %i controls, from %i, back %s: %i', (n, at, back, want) => {
    expect(nextStop(n, at, back)).toBe(want);
  });
});
