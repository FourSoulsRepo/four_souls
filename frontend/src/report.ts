// What went wrong, for the log (37.6). The app keeps no log file: the
// lines go to the webview's console and, through Wails, to stderr of the
// terminal the app was started from. Nothing is sent anywhere.
import { logError } from './bridge';
import { errorWords } from './errorWords';

// report logs an error: where it happened, its words, and its stack.
export function report(where: string, e: unknown, components = ''): void {
  const stack = e instanceof Error ? (e.stack ?? '') : '';
  logError([`${where}: ${errorWords(e)}`, stack, components].filter((s) => s !== '').join('\n'));
}
