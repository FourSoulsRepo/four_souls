# Linters

Both linters are strict and include security rules. CI fails on any finding.

## Go: golangci-lint

Config: `.golangci.yml` (golangci-lint config v2), shared by every game module. The [rules engine](https://github.com/FourSoulsRepo/rules_engine) is linted in its own repo with a copy of this file. `mise run lint` here skips it, a linked clone too; it only checks that both `go.mod` pin one engine version (ADR 055).

```sh
mise run lint
```

Enabled groups:

* Security: `gosec`, `bodyclose`, `noctx`, `errorlint`, `errchkjson`, `depguard` and others.
* Correctness: `errcheck` (with type assertions and blank checks), all of `govet`, `staticcheck`, `nilerr`, `exhaustive`, `forcetypeassert`, `contextcheck`, `containedctx` and others.
* Style: `revive`, `misspell`, `godot`, `whitespace`; formatters `gofumpt` and `goimports`.

`depguard` encodes architecture rules: `pkg/` modules never import the app or Wails, and the rules engine never imports `os`, `net`, `time` or `math/rand`. The engine's rule lives in the engine repo's `.golangci.yml`. Two more keep the server's parts apart: `bot-honest` (a bot never imports the server, `pkg/server/internal/world` or a card set) and `no-enginetest` (the server and the bots never import `enginetest`). The rules match files by path; `TestDepguardGlobs` in the root package fails when a glob of theirs matches no Go file, as after a package moves (GR-82, ADR 054).

golangci-lint must be built with a Go version at least as new as your local toolchain. An older binary fails with errors like "export data version 4 is greater than maximum supported version". So `mise.toml` names it as a Go package, `go:github.com/golangci/golangci-lint/v2/cmd/golangci-lint`, and mise builds it from source with the repo's Go ([Developer setup](Developer-setup)); `mise run doctor` checks its Go. Its version there is the one source for the script, `mise run doctor` and CI. mise keeps that build when Go is raised later; then rebuild it:

```sh
mise install -f go:github.com/golangci/golangci-lint/v2/cmd/golangci-lint
```

## Shell: shellcheck

`mise run lint` also runs `shellcheck -x` on `scripts/*.sh` and `release/*.sh` when shellcheck is installed; without it, it says so and skips them. It is a tool of `mise.toml`: the developer profile of the setup script installs it, the translator profile does not.

## Generated bindings: check-wailsjs.sh

`mise run lint` also runs `scripts/check-wailsjs.sh` (FR-86). It generates the Wails bindings into a temporary folder, as `wails generate module` does, and compares them with the tracked `frontend/wailsjs/`. When they differ, run `wails generate module` and commit the result. So a new Go binding or a new field, e.g. a setting, cannot stay unseen by the TypeScript compiler.

## Frontend: TypeScript

`frontend/tsconfig.json` is `strict`, plus the flags that find dead or unsafe code (37.10): unused locals and parameters, missing returns, fallthrough in a `switch`, unreachable code, `override`, side-effect imports, type-only imports. `noUncheckedIndexedAccess` makes `list[0]` and a regular expression's group possibly `undefined`: app code narrows it (`const [, name = ''] = match`), never with `!`; a unit test takes it with `must()` from `src/testing.ts`.

`src/css-vars.d.ts` lets a `style` hold CSS variables (`'--fill'`), so no style needs a cast and a misspelt property is an error.

## Frontend: ESLint

Config: `frontend/eslint.config.js` (ESLint 10 flat config).

```sh
cd frontend
npm run lint
```

Presets: typescript-eslint strict and stylistic type-checked, `@eslint-react` strict type-checked, React Hooks, `eslint-plugin-security`, `eslint-plugin-no-unsanitized`. Extra rules:

* `eval`, `new Function`, string timers and `javascript:` URLs are errors.
* `dangerouslySetInnerHTML` is an error.
* Only `src/bridge/` may import the generated Wails bindings, and `src/fakeBridge.ts`, for their types.
* A `switch` over a union names every member or has a `default` (`switch-exhaustiveness-check`, FR-81). So a new screen or effect kind fails until something draws it. The effect switches in `animations.ts`, `effects.ts` and `pace.ts` have no `default` on purpose: a new effect kind needs a decision about its claim, its weight and the played card.
* No UI text in JSX: letters in JSX text, text attributes, or strings shown as children are errors; the text goes to `en.json` and `t()` (ADR 021, [Client](Client#languages)). The dev-only card gallery is exempt.
* A function has a complexity of 25 at most (`complexity`, 37.23): components draw, hooks and pure functions decide. A function over it has an exception on the line before, with the reason: `// eslint-disable-next-line complexity -- one flat switch over the effect kinds`. A long flat `switch` over kinds is a good reason, and so is markup where each part shows by one condition; mixed decisions are not. An exception that is no longer needed fails the run too. `git grep "complexity --"` lists them; `HandCard.tsx` has its one in the config until 37.24.

Warnings fail the run (`--max-warnings 0`).

## UI tests: TypeScript and ESLint

`mise run frontend` also checks `e2e/` (37.11), with the frontend's TypeScript and ESLint, so `e2e/` has no copy of them:

```sh
cd e2e
npm run typecheck
npm run lint
```

`e2e/tsconfig.json` extends the frontend's, so every strict flag holds there too. It adds Node's types (`@types/node`, in `e2e/` only) and the app's global types.

`frontend/eslint.e2e.config.js` is a small set, for what makes a test pass or fail for no reason:

* A promise nobody waits for, or given where none is expected (`no-floating-promises`, `no-misused-promises`), and `await` on something that is no promise.
* Unused variables and `any`.
* `test.only` and `test.fixme`; a `test.skip` that asks the page, or always skips: a test that does not suit its deal fails ([Frontend tests](Frontend-tests#ui-tests)).
* A hand-written type of `window.fourSouls`.
