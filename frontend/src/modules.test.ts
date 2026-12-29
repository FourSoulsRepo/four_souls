import { describe, expect, it } from 'vitest';
import client from '../../docs/wiki/Client.md?raw';
import website from '../../docs/wiki/Website-wasm.md?raw';

// The wiki's module lists (37.27, FR-87): each module has its row, and no
// row names a file that is gone. The website's page has a list of its own.

// listed are the files in the first column of a section's table. A folder's
// row (`src/screens/`) stands for no module.
function listed(doc: string, heading: string): string[] {
  const section = doc.split(`\n## ${heading}\n`)[1]?.split(/\n##+ /)[0] ?? '';
  return [...section.matchAll(/^\| (`[^|]*) \|/gm)].flatMap(([, cell = '']) => [...cell.matchAll(/`([^`]+\.tsx?)`/g)].map(([, file = '']) => file));
}

describe('the wiki lists each module once', () => {
  const isModule = (path: string) => !/\.(test|d)\.tsx?$/.test(path);
  const app = Object.keys(import.meta.glob('./**/*.{ts,tsx}')).filter(isModule);
  const site = Object.keys(import.meta.glob(['../site/**/*.{ts,tsx}', '!../site/vite.config.ts'])).filter(isModule);

  it('Client.md, Files: the app', () => {
    const files = listed(client, 'Files').filter((f) => f !== 'src/translations.test.ts');
    expect(files.sort()).toEqual(app.map((path) => path.replace('./', 'src/')).sort());
  });

  it('Website-wasm.md, The page: the website', () => {
    expect(listed(website, 'The page').sort()).toEqual(site.map((path) => path.replace('../site/', '')).sort());
  });
});

describe('listed', () => {
  it('reads the first column of the one table', () => {
    const doc = '\n## Other\n\n| `z.ts` | |\n\n## Files\n\n| File | What |\n|---|---|\n| `a.ts`, `b/c.tsx` | not `d.ts` |\n| `b/` | |\n\n### More\n\n| `y.ts` | |\n';
    expect(listed(doc, 'Files')).toEqual(['a.ts', 'b/c.tsx']);
  });
});
