// What the build leaves out, and its own check (vite.shared.ts, FR-32,
// FR-37); no page code. Three things stay in the repo and never ship:
// the translator notes of en.json (ADR 021), locales/server-keys.json,
// which only a unit test reads, and the card gallery, a test screen.

// Built is a file of the bundle: its text, and the source files in it.
export interface Built {
  name: string;
  text: string;
  sources: readonly string[];
}

type Entries = Record<string, { text: unknown; note?: string }>;

// withoutNotes is en.json with its texts only.
export function withoutNotes(json: string): string {
  const entries = Object.entries(JSON.parse(json) as Entries);
  return JSON.stringify(Object.fromEntries(entries.map(([key, { text }]) => [key, { text }])));
}

// plainRun is a note's first long run of letters and spaces: it reads
// the same in the bundle however the string is quoted there.
const plainRun = /[A-Za-z ]{24,}/;

// leftovers names what is still in the build. json is en.json as it is
// in the repo. A few notes share words with a text, a card or a rule, so
// some runs are always found; the notes come back all at once, so half
// of them is the sign.
export function leftovers(files: readonly Built[], json: string): string[] {
  const runs = Object.values(JSON.parse(json) as Entries).flatMap((e) => plainRun.exec(e.note ?? '')?.[0] ?? []);
  const out: string[] = [];
  for (const { name, text, sources } of files) {
    const notes = runs.filter((run) => text.includes(run));
    if (notes.length * 2 > runs.length) {
      out.push(`${String(notes.length)} translator notes in ${name}, e.g. "${notes[0] ?? ''}"`);
    }
    if (sources.some((id) => id.includes('/locales/server-keys.json'))) {
      out.push(`server-keys.json in ${name}`);
    }
    if (sources.some((id) => id.includes('/screens/CardGallery.')) || text.includes('.gallery')) {
      out.push(`the card gallery in ${name}`);
    }
  }
  return out;
}
