<p align="center">
  <img src="./packages/extension/icon-source.svg" width="80" height="80" alt="Backseat Browser logo" />
</p>

<h1 align="center">Backseat Browser</h1>

<p align="center">Let your coding agents use your own browser.</p>

<p align="center">
  <a href="./docs/user/install.md"><strong>Install</strong></a> ·
  <a href="./docs/README.md">Docs</a> ·
  <a href="./docs/user/privacy.md">Privacy</a> ·
  <a href="./SECURITY.md">Security</a> ·
  <a href="./CONTRIBUTING.md">Contributing</a>
</p>

<!-- A short video will replace this image later. -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/hero-dark.webp" />
    <img src="./.github/readme/hero-light.webp" width="100%" alt="A shop page in the browser, with the Backseat Browser side panel asking whether Claude Code may click “Add to cart”" />
  </picture>
</p>

Backseat Browser is a Chromium extension that gives coding agents your signed-in browser as tools: they can read
pages, click, type and open tabs. A side panel lets you start an agent on the tab you are looking at and answer its
questions there.

It does not run a model of its own. The agent you already use does the work: Claude Code, Codex, a T3 Code thread or
any other MCP client.

## What you get

- **Your own browser.** Agents work in the browser you are signed in to, so they see what you see. Each agent gets
  its own tab group and only the tabs you share with it.
- **It asks first.** By default every site asks before an agent reads it, opens it, acts on it or runs a script in
  it. You can allow reading, or everything, one site at a time.
- **Passwords stay out.** Password fields and other secret values are removed in the browser before a page reaches
  the agent. When an agent needs a password typed, you type it in the side panel. [What is and is not
  covered](./docs/user/privacy.md).
- **Works with your agents.** Claude Code, Codex, T3 Code and any MCP client, through five tools: `tabs`, `read`,
  `screenshot`, `act` and `run_js`.
- **A side panel for threads.** Start or continue a thread with your current tab. With T3 Code running, the panel
  is a T3 Code client; without it, it runs Claude Code or Codex directly.
- **Low token cost.** The five tool definitions are about 600 tokens. In a benchmark of local tasks with a real
  model, agents used 0.22x to 0.57x the tool tokens they used with Chrome DevTools MCP, Playwright MCP,
  agent-browser and Playwriter, and 0.89x against Chrome DevTools MCP's `--slim` mode
  ([method, and where it loses](./docs/decisions.md#how-it-is-checked)).

## Install

Backseat Browser is early. The extension is not in a browser store yet and the helper is not on npm yet, so for now
you build the extension from this repository. Only Linux has been run; macOS and Windows are written but untested.

You need a Chromium-based browser (Chrome, Chromium, Brave, Edge or Vivaldi) and Node.js 20 or newer.

1. **Build and load the extension.** Follow the [development runbook](./docs/operations/00_development.md) to run
   `pnpm install` and `pnpm build`, then load `packages/extension/.output/chrome-mv3` as an unpacked extension on the
   browser's extensions page. A welcome tab opens with the next step.
2. **Install the helper**, the small program that connects the browser to your agents. Run this from any folder:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/stdotwork/backseat-browser/main/scripts/install-test-build.sh | sh
   ```

   Once the package is on npm, this becomes `npx backseat-browser@latest setup`. The side panel shows the command
   that fits your build, and finds the helper a few seconds after it is installed.
3. **Add your agents.** In the side panel, open Settings → General → Connections and press Add next to Claude
   Code or Codex.

[Install](./docs/user/install.md) covers T3 Code, other MCP clients, other browser profiles, updating and removing it.

## Try it

Open a page you are signed in to, open the Backseat Browser side panel from its toolbar button (under the puzzle
piece until you pin it), and type a task about the page, for example:

> Find the cheapest item on this page and add it to my cart.

You should see the agent read the tab, then a card in the panel asking whether it may click. Press **Allow once**
(or Enter). The agent's steps show in the thread as it works.

## Documentation

- [Install](./docs/user/install.md)
- [Permissions and tab sharing](./docs/user/permissions.md)
- [Privacy: what the agent can see](./docs/user/privacy.md)
- [The side panel](./docs/user/side-panel.md)
- [Tools reference](./docs/user/tools.md)
- [Troubleshooting](./docs/user/troubleshooting.md)

[All docs](./docs/README.md) has the full list, including how it works inside.

## Contributing

Bug reports and small, focused fixes are welcome. For a larger change, open an issue first.

- Read [CONTRIBUTING.md](./CONTRIBUTING.md) before you open a pull request.
- Build and test with the [development runbook](./docs/operations/00_development.md).
- Report security problems privately, as [SECURITY.md](./SECURITY.md) describes.

## License

Apache-2.0, see [LICENSE](./LICENSE). Code adapted from other projects is listed in
[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
