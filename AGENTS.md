# AGENTS.md

Backseat Browser exposes the user's own signed-in Chromium browser as MCP tools for coding agents (Claude Code, Codex,
T3 Code threads and any MCP client), and adds a side panel that starts and continues real agent sessions, through T3
Code or directly. It never runs its own agent loop: the agent the user picks does the work, with the browser tools
injected.

This file is the short guide: what must not break, the rules for working here, and where everything else is. How each
part behaves, with its numbers, file references and known gaps, is in [docs/](docs/README.md).

## What we never compromise on

1. **The owner stays in control.** An agent reads, opens, acts on or runs a script in a site only after the owner
   allows it: a prompt, a site setting, or T3 Code's Full access while T3 confirms it. It sees only the tabs of its
   own tab group and the tabs the owner shares, and the owner can take a tab back at any time. See
   [sessions and permissions](docs/internals/07_sessions-and-permissions.md).
2. **Secrets never reach the agent.** Password and other secret values are removed in the extension, before a page
   leaves the browser, and a value only the owner enters goes from the side panel straight into the field. What this
   does not cover is written down, not hidden: [secrets and redaction](docs/internals/06_secrets-and-redaction.md).
3. **Low token cost, measured.** The tool definitions and every reply are counted by `pnpm bench` against
   `bench/budget.json`, and CI fails over budget. A change meant to make agents cheaper is also measured with
   `pnpm bench:agent`. See [benchmarks](docs/operations/01_benchmarks.md).
4. **Any MCP agent.** The tools are one stdio MCP server, the same for Claude Code, Codex, T3 Code threads and any
   other MCP client. A client without MCP form elicitation still gets every prompt in the side panel.
5. **No agent loop of our own.** Backseat Browser never runs a model. The side panel starts the agent the owner picks,
   through T3 Code or directly.

## Ways to hurt yourself

1. **The owner's live browser profile.** Use test tabs only; ask before touching anything else in it
   ([What agents may do](#what-agents-may-do)).
2. **The owner's live agent and T3 configuration** (`~/.claude`, `~/.codex`, T3's settings). Tests that touch it or
   start agents use a temporary `HOME` and XDG folders ([Checks](#checks)); changing the real one needs the owner's
   yes first ([What agents may do](#what-agents-may-do)).
3. **The owner's display.** Browser checks run headless or on another machine, never on the owner's desktop display
   ([Checks](#checks)).
4. **Secrets in tracked files.** No password, token or key, not even a test-only one, goes into a tracked file, a
   commit message, a PR or an issue.
5. **Private notes in the public repo.** Nothing from `.private/` and none of the owner's messages, machine names,
   addresses, model routes or research notes go into this repo, its commits, branches or PRs (see
   [Private](#private)).

## Layout

- `packages/extension` — the WXT Manifest V3 Chromium extension, including its service worker and side panel.
- `packages/server` — the Node.js/TypeScript daemon, Chrome native host and stdio MCP server. The `backseat-browser`
  binary in `dist/cli.js` provides all three commands, plus `setup` and `uninstall`.
- `packages/helper` — the npm package `backseat-browser` (not published yet): `build.mjs` bundles the server and its
  dependencies into one file, `dist/cli.js`, which is what users install
  ([installing the helper](docs/internals/02_installing-the-helper.md)).
- `scripts/` — `install-test-build.sh` (installs the packed helper from a GitHub prerelease, the stand-in for npm
  until the package is published) and `publish-test-build.sh` (refreshes that prerelease from a checkout).
- `packages/protocol` — the versioned types shared by the extension and background program.
- `docs/` — how everything works ([index](docs/README.md)); `docs/decisions.md` holds the lasting v1 design decisions,
  tradeoffs and out-of-scope boundaries.
- `e2e/` — the Playwright end-to-end harness; `e2e/harness.mjs` holds the setup the end-to-end run and the benchmark
  share (temporary HOME, headless Chromium with the extension, MCP clients).
- `bench/` — the token benchmark, its fixed pages and its budget; `bench/compare` (Backseat Browser against other
  browser MCP servers, scripted calls) and `bench/agent` (the same, with a real model in the loop).
- `.github/workflows/ci.yml` — the pull request and `main` checks.

## Commands

Run these from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm e2e
pnpm bench
pnpm bench:compare
pnpm bench:agent
```

What each command writes and needs, the CLI from a checkout, the test builds and the environment variables are in
[development](docs/operations/00_development.md). The benchmarks are in
[benchmarks](docs/operations/01_benchmarks.md), and what `pnpm e2e` checks is in
[testing](docs/internals/11_testing.md).

## Checks

- Every change: type check, lint and unit tests.
- Before merge: the end-to-end run (Chromium with the extension loaded, driving a local test page through the real
  tools).
- When the tools or page reading change: the token benchmark (`pnpm bench`), with its results in the PR and the change
  from the base branch's numbers. CI runs it and fails when a number is over its budget. For a change meant to make
  agents cheaper, also `pnpm bench:agent` (local, then `--sites real`).

Browser checks run headless or on another machine, never on the owner's desktop display.

Tests that touch agent configuration (`~/.claude`, `~/.codex`, T3's settings) or start agents run with a temporary
`HOME` and XDG folders, never against the machine's live configuration.

CI runs the `Checks` job (type check, lint, unit tests, build, the end-to-end run and the token benchmark) on every
pull request and push to `main`, and a ruleset on `main` requires it. Other jobs install the helper on macOS, Windows
and Node 20 and 22. Details: [CI](docs/operations/02_ci.md).

## What agents may do

Create branches, push them and open PRs. Ask first before touching the user's live browser profile beyond test tabs,
changing their T3, Claude or Codex configuration, or publishing to a web store or npm.

## How changes flow

- `main` is the only long-lived branch. Work on a task branch and open a PR against `main`.
- One concern per PR. A change in behaviour goes in its own PR, and the PR title says so.
- Commit messages and PR titles use Conventional Commits, scoped by part once parts exist, for example
  `feat(extension): ...` or `ci: ...`. Repo-wide docs use `docs: ...`.
- Open PRs ready for review, not as drafts. The owner reviews and merges.
- Licence: Apache-2.0 (`LICENSE`).

## Documentation

- `docs/internals/` explains how each part works, in reading order; `docs/operations/` holds the runbooks;
  `docs/decisions.md` records why. The [index](docs/README.md) links every page.
- When a change alters behaviour a page describes, update that page in the same PR. Keep a fact in one place and link
  to it.
- Keep conditions, numbers and the "not covered" and "not checked" notes exact: they are how a reader knows what is
  proven.

| Page | What it covers |
| --- | --- |
| [00 Glossary](docs/internals/00_glossary.md) | The words these pages use. |
| [01 Architecture](docs/internals/01_architecture.md) | Extension, native host, daemon, MCP server, tokens, protocol versions, panel and worker builds. |
| [02 Installing the helper](docs/internals/02_installing-the-helper.md) | The welcome tab, the setup card, `setup` and `uninstall`, helper errors. |
| [03 Reading pages](docs/internals/03_reading-pages.md) | `read`, refs, `find`, text, diffs, folded lists, outlines. |
| [04 Tabs and loads](docs/internals/04_tabs-and-loads.md) | The current tab, moving a tab, what a load replies, `read` with a url. |
| [05 Actions](docs/internals/05_actions.md) | `act`, settling, drawn inputs, dialogs, background tabs, other extensions' frames. |
| [06 Secrets and redaction](docs/internals/06_secrets-and-redaction.md) | The trust model, values only the owner enters, redaction and what it does not cover. |
| [07 Sessions and permissions](docs/internals/07_sessions-and-permissions.md) | Sessions, tab groups, site settings, prompts, the owner's mark on a tab. |
| [08 Side panel](docs/internals/08_side-panel.md) | Screens, cards and keys, the composer, attachments, Pick element, dictation, themes. |
| [09 T3 Code](docs/internals/09_t3-code.md) | Connecting to T3, which requests are checked, finding `t3`, Full access. |
| [10 Direct runs and claims](docs/internals/10_direct-runs-and-claims.md) | Claude Code and Codex run directly, stopping runs, claim codes. |
| [11 Testing](docs/internals/11_testing.md) | What `pnpm e2e` checks, the panel walk, captures. |
| [Development](docs/operations/00_development.md) | Commands, the CLI from a checkout, test builds, environment variables. |
| [Benchmarks](docs/operations/01_benchmarks.md) | `pnpm bench`, `bench:compare`, `bench:agent`. |
| [CI](docs/operations/02_ci.md) | The workflows and what each job runs. |
| [Release](docs/operations/03_release.md) | Version numbers, the release workflow, what changes before npm and the store. |

## Reference projects

Much of this project is drawn from existing work: Browsentic, Playwriter, T3 Code, Playwright MCP and others. Copy
code only from openly licensed projects; keep their licence and copyright notices, mark copied files as changed, and
list each source in `THIRD_PARTY_NOTICES.md`. Claude in Chrome and the Codex Chrome plugin are proprietary: study
their behaviour and tool design, never copy their code.

## Private

If `.private/AGENTS.md` exists, read it too: it holds the owner's private instructions and notes. Keep the owner's
messages, machine names, addresses, model routes and research notes out of this repo, its commits, branches and PRs.
Confirmed plans, decisions and major tradeoffs are written up in `docs/` in plain terms.
