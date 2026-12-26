import { describe, expect, it } from 'vitest';
import { hasRulesFile } from './rulesFiles';

describe('hasRulesFile', () => {
  it('finds a rules file among the modules', () => {
    expect(hasRulesFile(['/r/frontend/src/site/rules.ts', '/r/.cache/engine/docs/rules/setup.md?raw'])).toBe(true);
  });

  it('finds none in a build without rules', () => {
    expect(hasRulesFile([])).toBe(false);
    expect(hasRulesFile(['/r/frontend/src/site/rules.ts', '/r/frontend/src/site/RulesView.tsx'])).toBe(false);
  });

  it('does not count the files the site leaves out', () => {
    expect(hasRulesFile(['/r/.cache/engine/docs/rules/README.md?raw', '/r/.cache/engine/docs/rules/open-questions.md?raw'])).toBe(false);
  });
});
