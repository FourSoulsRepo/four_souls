// errorWords is an error's name and message, in the browser's words. It
// has no imports: the rules website uses it too.
export function errorWords(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}` : String(e);
}
