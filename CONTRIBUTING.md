# Contributing

Thanks for helping. This page is the short version. [AGENTS.md](AGENTS.md) describes how the code and the checks
work in depth, and [docs/decisions.md](docs/decisions.md) records why T3-Tab is built this way and what is out of
scope.

## Setup

You need the Node.js and pnpm versions named in `package.json` (`engines`). Run these from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm e2e
pnpm bench
```

`pnpm build` writes the extension to `packages/extension/.output/chrome-mv3`, which you can load unpacked in a
Chromium-based browser. `pnpm bench:compare` and `pnpm bench:agent` compare T3-Tab with other browser tools;
`pnpm bench:agent` spends real model quota. Their READMEs are in `bench/compare` and `bench/agent`.

## Checks

- Every change: `pnpm typecheck`, `pnpm lint` and `pnpm test`.
- Before merge: `pnpm e2e`, which drives a headless Chromium with the extension loaded through the real tools.
- When the tools or the way pages are read change: `pnpm bench`, with its table and the change from `main` in the
  pull request. CI runs it and fails when a number is over its limit in `bench/budget.json`. Raise a limit only on
  purpose and give the reason in the pull request.

CI runs these on every pull request.

## Rules for browser and agent tests

- Run browsers headless, or on another machine. Never run a test on your own desktop display or in your own
  browser profile.
- A test that touches agent configuration (`~/.claude`, `~/.codex`, T3 Code's settings) or starts an agent uses a
  temporary `HOME` and XDG folders, never your real configuration.

## Pull requests

- `main` is the only long-lived branch. Work on a branch and open a pull request against `main`.
- One concern per pull request. A change in behaviour goes in its own pull request, and its title says so.
- Titles and commit messages use [Conventional Commits](https://www.conventionalcommits.org/), scoped by part, for
  example `fix(extension): ...`, `feat(server): ...`, `docs: ...` or `ci: ...`.
- Copy code only from openly licensed projects. Keep their licence and copyright notices, mark copied files as
  changed and list each source in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Do not copy code from Claude in
  Chrome or the Codex Chrome plugin; they are proprietary.

By contributing you agree that your work is licensed under Apache-2.0 (see [LICENSE](LICENSE)).

## Security problems

Do not open a public issue for a vulnerability. See [SECURITY.md](SECURITY.md).
