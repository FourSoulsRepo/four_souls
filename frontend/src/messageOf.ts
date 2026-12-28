// The words for an error of a Go call (FR-70): Go's message in the
// player's language, else the error's own words.
import { say, t } from './i18n';
import { plainNames, type Msg } from './protocol';

// messageOf turns a rejected call into a message for the player. Wails
// rejects with Go's error string: a message as JSON when Go has words
// for it (ADR 021), else the error's own words.
export function messageOf(e: unknown): string {
  const text = typeof e === 'string' ? e : e instanceof Error ? e.message : undefined;
  if (text === undefined) {
    return t('error.unknown');
  }
  const m = goMsgs(text)?.[0];
  return m ? say(m, plainNames) : text;
}

// deckRatiosText says why the deck ratios can't be used (GS-07): Go's
// head line, with the short groups' lines joined into it.
export function deckRatiosText(why: string): string {
  const msgs = goMsgs(why) ?? [];
  const head = msgs.at(0);
  if (!head) {
    return why;
  }
  const list = msgs
    .slice(1)
    .map((g) => say(g, plainNames))
    .join(', ');
  return say({ ...head, args: { ...head.args, groups: list } }, plainNames);
}

// goMsgs reads messages Go sent as JSON text: one, or a list; else null.
function goMsgs(text: string): Msg[] | null {
  if (!text.startsWith('{"key"') && !text.startsWith('[{"key"')) {
    return null;
  }
  try {
    const v: unknown = JSON.parse(text);
    const list = Array.isArray(v) ? v : [v];
    return list.filter((m): m is Msg => typeof m === 'object' && m !== null && typeof (m as Msg).key === 'string');
  } catch {
    return null;
  }
}
