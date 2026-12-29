// trapsLayers tells if this webview starts a stacking context on a box
// of the given style (FR-60, 37.17). The board's cell measures itself
// with container-type; an old engine may trap the history strip's layers
// in it, under the players' cards. Drawn and removed in one task, so it
// never shows. The style is a parameter so the e2e test can ask about
// one that every engine traps; the function runs in the page by itself.
export function trapsLayers(style: string): boolean {
  const box = 'display: block; width: 40px; height: 40px;';
  const host = document.createElement('div');
  host.style.cssText = `position: fixed; top: 0; left: 0; ${box}`;
  // The second box lies over the first by its place in the page, unless
  // the first starts a stacking context: that is painted after both.
  const cell = document.createElement('div');
  cell.style.cssText = `${box} ${style}`;
  const over = document.createElement('div');
  over.style.cssText = `${box} margin-top: -40px;`;
  host.append(cell, over);
  document.body.append(host);
  const top = document.elementFromPoint(20, 20);
  host.remove();
  return top === cell;
}
