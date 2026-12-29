// The site build's own check (site/vite.config.ts, needRules); no page code.

// hasRulesFile tells whether a build's modules hold a rules file the site
// shows, as rules.ts picks them: not README.md nor open-questions.md.
export function hasRulesFile(moduleIds: readonly string[]): boolean {
  return moduleIds.some((id) => /\/docs\/rules\/(?!README\.md|open-questions\.md)[^/]+\.md(\?|$)/.test(id));
}
