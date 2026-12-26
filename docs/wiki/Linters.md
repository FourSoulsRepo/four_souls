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

## Frontend: ESLint

Config: `frontend/eslint.config.js` (ESLint 10 flat config).

```sh
cd frontend
npm run lint
```

Presets: typescript-eslint strict and stylistic type-checked, `@eslint-react` strict type-checked, React Hooks, `eslint-plugin-security`, `eslint-plugin-no-unsanitized`. Extra rules:

* `eval`, `new Function`, string timers and `javascript:` URLs are errors.
* `dangerouslySetInnerHTML` is an error.
* Only `src/bridge/` may import the generated Wails bindings.
* No UI text in JSX: letters in JSX text, text attributes, or strings shown as children are errors; the text goes to `en.json` and `t()` (ADR 021, [Client](Client#languages)). The dev-only card gallery is exempt.

Warnings fail the run (`--max-warnings 0`).
