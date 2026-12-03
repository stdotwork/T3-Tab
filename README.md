# Backseat Browser

Backseat Browser gives your coding agents (Claude Code, Codex, T3 Code threads and any other MCP client) your own signed-in
Chromium browser as tools, and adds a side panel where you start and continue agent sessions. It never runs a model
itself: the agent you pick does the work.

**Status:** early. The extension is not in a browser store yet and the `backseat-browser` package is not on npm yet, so today
you build the extension yourself and install the helper with a test script (see [Install](#install)). Only Linux has
been run.

## What you get

- **Five tools** for any MCP client: `tabs` (list, open, switch and move tabs), `read` (the page as text with short
  refs for its elements), `screenshot`, `act` (click, type, fill, select, press keys, scroll, hover, wait) and
  `run_js` (a script in the page, for what the others do not cover). Replies are capped at 12,000 characters and a
  long page is sent as an outline.
- **A side panel** that starts an agent session with your current tab, or continues one. With T3 Code running it
  is a T3 Code client; without it the panel runs Claude Code or Codex directly.
- **Permission prompts.** Each site is `ask`, `read` or `allow`. By default every new site asks before an agent
  reads it, opens it, acts on it or runs a script in it. An agent only sees tabs it opened in its own tab group,
  or tabs you share from the panel.
- **Redaction.** Password fields and other secret values are removed in the extension, before a page leaves the
  browser, and show as `value=<redacted>` with no length. What this does not cover is listed in
  [Secrets and redaction](docs/internals/06_secrets-and-redaction.md#not-covered).
- **Small token cost.** The tool definitions are about 630 estimated tokens in all (CI fails above the limit in
  [bench/budget.json](bench/budget.json)). In a benchmark of local tasks with a real model (Haiku 5.5, 5 repeats),
  Backseat Browser used 0.22x to 0.57x the tokens that Chrome DevTools MCP (default), Playwright MCP, agent-browser and
  Playwriter used for the tools; against Chrome DevTools MCP with `--slim` it used 0.89x. Details, and where Backseat Browser
  loses, are in [docs/decisions.md](docs/decisions.md); the method is in [bench/agent](bench/agent/README.md) and
  [bench/compare](bench/compare/README.md).

## Install

You need a Chromium-based browser (Chrome, Chromium, Brave, Edge or Vivaldi) and Node.js 20 or newer. Nothing is
installed system-wide and no administrator rights are needed.

1. **Add the extension.** It is not in a store yet. Build it (see [CONTRIBUTING.md](CONTRIBUTING.md) for the
   tools you need) and load the folder `packages/extension/.output/chrome-mv3` as an unpacked extension on the
   browser's extensions page. On a fresh install the extension opens a welcome tab whose one button copies the
   setup command and opens the side panel.
2. **Install the helper.** The helper is the part that has to live on your machine: it connects the browser to your
   agents and is started by the browser when needed. Run, from any folder:

   ```sh
   npx backseat-browser@latest setup
   ```

   The package is not published yet, so until it is, run the test command, which downloads the packed helper from
   this repository's `helper-test-build` prerelease and runs the same `setup`:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/stdotwork/backseat-browser/main/scripts/install-test-build.sh | sh
   ```

   The panel finds the helper a few seconds later, with no reload and no browser restart. It shows whichever of
   the two commands matches the build you have.
3. **Add your agents** with the buttons in the panel's Settings (Claude Code, Codex), and connect T3 Code from the
   panel if you use it.

To update the helper, run the same command again. When the extension and the helper are out of step, the panel
says which one is behind.

### What the extension asks for

| Permission | What it is for |
| --- | --- |
| `debugger` | Reads the page's accessibility tree and sends clicks, keys and scrolls through the browser's debugging protocol. This is how every tool works on a page. |
| `nativeMessaging` | Starts and talks to the helper through the browser's native host. |
| `sidePanel` | The side panel. |
| `tabs` and `tabGroups` | Lists and opens tabs, and keeps each agent session's tabs in its own tab group. |
| `webNavigation` | Sees when a page loads, changes site, or opens another tab, so approvals follow the site a tab is really on. |
| `storage` | Keeps your site settings, theme and drafts. |
| `scripting` and access to all sites (`<all_urls>`) | Used only to clear another extension's frame (a password manager's autofill menu, say) from a page, because the browser drops the debugger from a tab that has one. It runs only while a tool call you approved is on that site. |

Access to all sites does not let an agent read or act on a site: that still needs your approval, per site.

### Platforms

| System | Helper folder | Browser registration |
| --- | --- | --- |
| Linux | `~/.local/share/backseat-browser` (`$XDG_DATA_HOME` if set) | A manifest in each browser's profile folder, `NativeMessagingHosts/` |
| macOS | `~/Library/Application Support/Backseat Browser` | The same, under `~/Library/Application Support/<browser>` |
| Windows | `%LOCALAPPDATA%\Backseat Browser` | A key under `HKCU\Software\<browser>\NativeMessagingHosts` |

Only Linux has been run, with Node.js 26.13.1. The macOS and Windows installs are written and unit-tested but have
not been run on those systems, so expect problems there and please report them.

A browser started with its own `--user-data-dir` reads native host manifests from that folder only. `setup` finds
such browsers while they are running; for one that is not running, pass its folder with
`npx backseat-browser@latest setup --user-data-dir <folder>`.

### Remove it

```sh
npx backseat-browser@latest uninstall
```

This removes everything `setup` added: the helper folder, the browser registrations, the Claude Code and Codex
entries and the helper's saved state, and stops the background program. Add `--claude` or `--codex` to remove only
that agent's entry. Then remove the extension on the browser's extensions page. If you installed with the test
command, run the helper's own launcher instead, for example `~/.local/share/backseat-browser/backseat-browser uninstall` on Linux
(`backseat-browser` in the helper folder in the table above).

## Troubleshooting

- **The panel says the helper is missing.** Run the setup command the panel shows, in a terminal. The panel checks
  again every few seconds. If `npx` or `node` is "not found", install Node.js 20 or newer from
  <https://nodejs.org>.
- **The panel says the helper is not registered, or registered for another extension.** Run `setup` again so it
  registers the native host for this browser. If the browser runs with its own `--user-data-dir`, pass that folder.
- **The panel says the helper or the extension is behind.** The two must speak the same protocol version. If the
  helper is behind, run the setup command again; it needs no reload. If the extension is behind, update or reload
  it on the browser's extensions page.
- **After you rebuilt the extension, the panel closes and says it is still an old build.** Reload the extension on
  its extensions page.
- **An agent says no browser is connected.** Open the browser, and open the side panel once so the helper starts. Then
  call the tool again.
- **A page cannot be read.** `chrome:` pages, other extensions' pages, `view-source:` and the Chrome Web Store are
  refused by every tool.

To check which helper you have, run `backseat-browser --version`, or look at `install.json` in the helper folder.

## Developing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the commands and checks, [the docs](docs/README.md) for how everything
works, and [docs/decisions.md](docs/decisions.md) for why it is built this way. Report a security problem as
[SECURITY.md](SECURITY.md) describes, not in a public issue.

Code adapted from other open projects is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Licence

Apache-2.0, see [LICENSE](LICENSE).
