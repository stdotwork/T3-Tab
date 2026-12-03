# Backseat Browser docs

## Using Backseat Browser

- [Install](./user/install.md): the extension, the helper, connecting your agents, updating and removing it
- [Permissions and tab sharing](./user/permissions.md): site settings, prompts, tab groups and T3 Code's Full access
- [Privacy](./user/privacy.md): what an agent can see, what is redacted, and what is not covered
- [The side panel](./user/side-panel.md): threads, T3 Code and direct runs, attachments, pick element, dictation, themes
- [Tools reference](./user/tools.md): the five MCP tools
- [Troubleshooting](./user/troubleshooting.md)

---

## Working on Backseat Browser

Start with [AGENTS.md](../AGENTS.md) (the rules for working in this repo), the
[development runbook](./operations/00_development.md) and [CONTRIBUTING.md](../CONTRIBUTING.md). Report a security
problem as [SECURITY.md](../SECURITY.md) describes.

The internals pages describe how each part behaves now, with the file each behaviour lives in and what is not covered
or not checked. [Design decisions](./decisions.md) records why it is built this way and what is out of scope.

### Internals (in reading order)

- [00 · Glossary](./internals/00_glossary.md)
- [01 · Architecture](./internals/01_architecture.md)
- [02 · Installing the helper](./internals/02_installing-the-helper.md)
- [03 · Reading pages](./internals/03_reading-pages.md)
- [04 · Tabs and loads](./internals/04_tabs-and-loads.md)
- [05 · Actions](./internals/05_actions.md)
- [06 · Secrets and redaction](./internals/06_secrets-and-redaction.md)
- [07 · Sessions and permissions](./internals/07_sessions-and-permissions.md)
- [08 · Side panel](./internals/08_side-panel.md)
- [09 · T3 Code](./internals/09_t3-code.md)
- [10 · Direct runs and claims](./internals/10_direct-runs-and-claims.md)
- [11 · Testing](./internals/11_testing.md)

### Runbooks

- [00 · Development](./operations/00_development.md)
- [01 · Benchmarks](./operations/01_benchmarks.md)
- [02 · CI](./operations/02_ci.md)
- [03 · Release](./operations/03_release.md)

### Decisions

- [Design decisions (v1)](./decisions.md)
