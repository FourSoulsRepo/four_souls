# Step 39. The rules website in its own folder

Goal: the website's page and the app's screens are in separate folders.

Decision: ADR 026; its options still hold, only the paths change.

## Owner request (2026-12-29)

1. Separate the website's files from the app's in `frontend/`.
2. The folder is `frontend/site/`, next to `frontend/src/`.
   1. Not a top-level folder: it needs its own npm packages.
   2. Two copies of React would break the components both use.
   3. Not "rules" in the name: the site also checks and builds situations.

## Sub-steps

### 39.1 Move the website to `frontend/site/` [ ]

1. Goal: one folder for the site; visitors see no change.
2. Tasks:
   1. `src/site/` and `site.html` move to `site/`; the page is `index.html`.
   2. The site gets its own `vite.config.ts`; `--mode site` goes.
   3. Plugins both builds use go to `vite.shared.ts`.
   4. Tests that scan the code still scan the site.
   5. Paths in tasks, e2e, wiki, use cases and ADR 026.
3. Done when:
   1. The same unit tests run as before.
   2. The built site is the same.
   3. `lint`, `test`, `frontend` and `e2e` pass.
4. Result (2026-12-29):
   1. The same 1,713 unit tests; the site's HTML and CSS are the same.
   2. Its JS differs only in file paths inside.
   3. Six planted faults in `site/` were each caught by a scanning test.
   4. `lint`, `test` and `frontend` pass.
   5. Open: the full `e2e` run, and the owner's review.
