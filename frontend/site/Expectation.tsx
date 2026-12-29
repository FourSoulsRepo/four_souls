// Whether the engine's answer matches the payload's expect, and what
// differs: the check view and the Review step show it. Nothing for a
// payload with no expect.
import { t } from '../src/i18n';
import type { Answer } from './engine';

export function Expectation({ answer: { matches, mismatch = [] } }: { answer: Answer }) {
  if (matches === undefined) {
    return null;
  }
  return (
    <div className={matches ? 'expect ok' : 'expect no'}>
      <p>{matches ? t('site.check.matches') : t('site.check.mismatch')}</p>
      {mismatch.length > 0 && (
        <ul>
          {mismatch.map((m, at) => (
            // A check written twice gives the same line twice (FR-107).
            <li key={`${m}-${String(at)}`}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
