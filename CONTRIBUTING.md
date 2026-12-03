# Contributing

Backseat Browser is early and maintained by a small team, so review time is the limit.

- **Bug reports** are the most useful help. Use the issue form and include the browser, system, helper version and
  the panel's message.
- **Small, focused fixes** are welcome. A fix for an obvious bug needs no issue; for anything larger, open an issue
  first so we can agree on the change before you write it.
- **New features, new tools and larger redesigns** need an agreed issue first. The tool set is kept small on purpose,
  and [docs/decisions.md](docs/decisions.md) lists what is out of scope.

## Build and test

The [development runbook](docs/operations/00_development.md) has the commands. In short, with the Node.js and pnpm
versions named in `package.json` (`engines`):

```sh
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm test
pnpm build
pnpm e2e
```

`pnpm e2e` runs a headless Chromium with the extension. When your change affects the tools or how pages are read, also
run `pnpm bench` and put its table, and the change from `main`, in the pull request. CI runs all of these.

Run browser tests headless, never in your own browser profile, and give any test that touches agent configuration a
temporary `HOME`. [AGENTS.md](AGENTS.md) has the full rules, and [the docs](docs/README.md) describe how everything
works.

## Pull requests

- One change per pull request, against `main`. A change in behaviour goes in its own pull request, and its title says
  so.
- Titles and commit messages use [Conventional Commits](https://www.conventionalcommits.org/), scoped by part, for
  example `fix(extension): ...` or `docs: ...`.
- Copy code only from openly licensed projects, keep their notices, and list each source in
  [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Never copy from Claude in Chrome or the Codex Chrome plugin; they
  are proprietary.

By contributing you agree that your work is licensed under Apache-2.0 (see [LICENSE](LICENSE)).

Releases are described in [the release runbook](docs/operations/03_release.md). Report security problems privately,
as [SECURITY.md](SECURITY.md) describes.
