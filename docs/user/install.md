# Install Backseat Browser

Backseat Browser has two parts: a browser extension, and a small helper program that connects the browser to your
agents. The browser starts the helper by itself when it is needed. Everything installs for your user only; no
administrator rights are needed.

## Requirements

- A Chromium-based browser: Chrome, Chromium, Brave, Edge or Vivaldi.
- Node.js 20 or newer, for the helper (and `curl` and `tar` for the test install command below).
- At least one agent: [Claude Code](https://claude.com/product/claude-code),
  [Codex](https://developers.openai.com/codex/cli), [T3 Code](https://t3.codes), or any other MCP client.

Only Linux has been run. The macOS and Windows installs are written and unit-tested but have not been run on those
systems, so expect problems there and please [report them](https://github.com/stdotwork/backseat-browser/issues).

## 1. Add the extension

The extension is not in a browser store yet, so you build it from this repository. You need the Node.js and pnpm
versions named in the root `package.json` (`engines`).

```sh
git clone https://github.com/stdotwork/backseat-browser
cd backseat-browser
pnpm install --frozen-lockfile
pnpm build
```

Open the browser's extensions page (`chrome://extensions`, or the same page in your browser), turn on Developer mode,
choose **Load unpacked** and pick `packages/extension/.output/chrome-mv3`.

A welcome tab opens. Its button copies the helper command and opens the side panel. Later you open the panel from the
extension's toolbar button; the browser keeps it under the puzzle piece until you pin it.

## 2. Install the helper

Run this in a terminal, from any folder:

```sh
curl -fsSL https://raw.githubusercontent.com/stdotwork/backseat-browser/main/scripts/install-test-build.sh | sh
```

This is a stand-in until the package is published. It downloads the packed helper from this repository's
`helper-test-build` prerelease and runs its `setup`. Once the package is on npm, the command will be:

```sh
npx backseat-browser@latest setup
```

The side panel always shows the command that fits your build, with a copy button. It finds the helper a few seconds
after `setup` finishes, with no reload or browser restart.

`setup` copies the helper into a folder of your own and registers it with every supported browser it finds:

| System | Helper folder | How the browser finds it |
| --- | --- | --- |
| Linux | `~/.local/share/backseat-browser` (`$XDG_DATA_HOME/backseat-browser` if set) | A manifest in `NativeMessagingHosts/` in each browser's profile folder |
| macOS | `~/Library/Application Support/Backseat Browser` | The same, under `~/Library/Application Support/<browser>` |
| Windows | `%LOCALAPPDATA%\Backseat Browser` | A key under `HKCU\Software\<browser>\NativeMessagingHosts` |

Options for `setup` (pass them to the test command as `| sh -s -- <options>`):

| Option | What it does |
| --- | --- |
| `--browser <chromium\|chrome\|brave\|edge\|vivaldi>` | Register only this browser. Repeat for more. Use it when none is found. |
| `--user-data-dir <folder>` | Also register the browser that uses this profile folder. Repeat for more. |
| `--agents` | Also add Backseat Browser to Claude Code and Codex, when found. |
| `--print` | Say what would be done and change nothing. |

`setup` exits with status 1 when it registered no browser, and says which option to use.

### A browser with its own profile folder

A browser started with `--user-data-dir` reads the registration from that folder only. `setup` finds such browsers
while they are running. For one that is not running, name its folder:

```sh
npx backseat-browser@latest setup --user-data-dir ~/my-browser-profile
```

With the test command, that is `... | sh -s -- --user-data-dir ~/my-browser-profile`.

Browsers running headless, and profiles in a temporary folder, are treated as test browsers and skipped unless you
name their folder this way.

## 3. Connect your agents

### Claude Code and Codex

In the side panel, open **Settings → General → Connections** and press **Add** next to Claude Code or Codex, or
pass `--agents` to `setup`. This adds a user-level MCP server named `backseat-browser` to that agent's own config
(`~/.claude.json` for Claude Code; `~/.codex/config.toml` for Codex, or `$CODEX_HOME/config.toml` if that is set), so
every session you start yourself gets the tools. Codex's entry sets a tool timeout of 330 seconds, because a call can wait for your answer to a prompt.

You do not need this for threads you start from the side panel: those get the tools by themselves.

### T3 Code

When T3 Code is running on the same machine, the side panel connects to it and starts its threads in T3 Code (see
[the side panel](./side-panel.md)). For threads you start in T3 Code itself, add Backseat Browser to T3 Code's MCP
servers, as [T3 Code's docs](https://github.com/pingdotgg/t3code/blob/main/docs/user/tools.md) describe, with the
command below.

### Any other MCP client

Add a stdio MCP server that runs the helper's launcher with the argument `mcp`. On Linux:

```json
{
  "mcpServers": {
    "backseat-browser": {
      "command": "/home/you/.local/share/backseat-browser/backseat-browser",
      "args": ["mcp"]
    }
  }
}
```

On macOS the launcher is `backseat-browser` in the helper folder in the table above. On Windows, the command is the
path of `node.exe` and the arguments are the installed `cli.js` (`%LOCALAPPDATA%\Backseat Browser\cli.js`, written
out in full) and `mcp`.

If your client has a tool timeout, set it above 310 seconds: that is how long Backseat Browser itself waits, including
for your answer to a prompt. [Tools](./tools.md) lists what the agent gets.

## Update

Run the same install command again. If a helper of another version is running, `setup` stops it and the browser starts
the new one. When the extension and the helper are out of step, the side panel says which one is behind: run the
command for the helper, or reload or update the extension on the extensions page.

To see which helper you have, run the launcher with `--version`, for example
`~/.local/share/backseat-browser/backseat-browser --version` on Linux, or look at `install.json` in the helper folder.

## Uninstall

```sh
npx backseat-browser@latest uninstall
```

If you installed with the test command, run the helper's own launcher instead, for example
`~/.local/share/backseat-browser/backseat-browser uninstall` on Linux.

This removes everything `setup` added: the browser registrations, the Claude Code and Codex entries, the helper folder
and its saved state, and stops the background program. To remove only one agent's entry and keep the rest, add
`--claude` or `--codex`, or run `claude mcp remove -s user backseat-browser` or `codex mcp remove backseat-browser`.

Then remove the extension on the browser's extensions page.

## What the extension asks for

| Permission | What it is for |
| --- | --- |
| `debugger` | Reads the page's accessibility tree and sends clicks, keys and scrolls through the browser's debugging protocol. Every tool works on a page this way. |
| `nativeMessaging` | Starts and talks to the helper. |
| `sidePanel` | The side panel. |
| `tabs` and `tabGroups` | Lists and opens tabs, and keeps each agent's tabs in its own tab group. |
| `webNavigation` | Sees when a page loads, changes site or opens another tab, so approvals follow the site a tab is really on. |
| `storage` | Keeps your site settings, theme and drafts. |
| `scripting` and access to all sites | Only to clear another extension's frame (a password manager's autofill menu, say) from a page, because the browser drops the debugger from a tab that has one. It runs only while a tool call you approved is on that site. |

Access to all sites does not let an agent read or act on a site. That still needs your approval, site by site; see
[permissions](./permissions.md).
