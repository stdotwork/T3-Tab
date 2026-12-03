# Benchmarks

Three benchmarks measure what Backseat Browser costs an agent. `pnpm bench` runs in CI and holds a budget;
`pnpm bench:compare` and `pnpm bench:agent` compare it with other browser MCP servers and run only by hand. When each
is needed is in [AGENTS.md](../../AGENTS.md#checks).

## `pnpm bench`

`pnpm bench` (after `pnpm build`) measures what an agent is sent, in characters and estimated tokens: the `tools/list`
payload (total and per tool) and each tool reply on six fixed tasks over five local pages (`bench/pages.mjs`): fill
and submit a form, open a hidden section, follow a link (and a `full` read sent with the click, answered in one line),
search a longer page with `read` given its address and `find`, then with `find`, a ref subtree, `all` and a screenshot
(text part, JPEG bytes and size, estimated image tokens), a catalogue too long to send whole: its outline from `read`
with its address, an order sent with a bad address whose `act` reply is the next page's outline with the error inside
the form, a `find` for an item the outline left out, and a `full` read after that outline, which sends the whole view;
and a delivery form whose State combobox opens its list of 20 states on a click and closes it when one is picked, the
`act` reply then counting the options that went in one line.

It drives the real tools through `e2e/harness.mjs` the way the end-to-end run does, with the bench site set to `allow`
so no prompt waits. It prints a markdown table and writes `bench/results/latest.json` (not committed) and the replies
it measured to `bench/results/latest.replies.txt`.

Text tokens are an estimate: the `o200k_base` encoding from the `gpt-tokenizer` package, not the tokenizer of any one
model; an image is estimated as width x height / 750.

### The budget

`pnpm bench --compare before.json` adds the change from an earlier results file. The run fails when a number is over
its limit in `bench/budget.json`, when a measured number has no limit, or when a limit measures nothing.
`pnpm bench --update-budget` rewrites the limits from the current run (the measured number plus 5%, plus 40% for JPEG
bytes, which vary with fonts); commit that change only on purpose and give the reason in the PR.
`pnpm bench --check results.json` judges a saved results file without a browser. Changing `bench/pages.mjs` changes
every number, so redo the budget with it.

## `pnpm bench:compare` and `pnpm bench:agent`

`pnpm bench:compare` and `pnpm bench:agent` (after `pnpm build`) set Backseat Browser against `chrome-devtools-mcp`
(default and `--slim`), Playwright MCP, agent-browser and Playwriter; neither is part of CI or `pnpm test`, and each
has a README in its folder. `bench:compare` sends each tool a fixed call sequence, no model, and counts what comes
back.

`bench:agent` runs a real model (headless Claude Code, Haiku 5.5 by default, one MCP server and no built-in tools, a
temporary HOME) on ten local tasks, or with `--sites real` on the frozen held-out set of eight public-site tasks
(`bench/agent/real-tasks.mjs`: change a task only because its site changed, never to suit a tool; needs network and
keeps the rate low). Success is checked from the page or a known answer, never from the model's words.

### How `bench:agent` judges a tool

Every run is also measured net of a no-tool baseline run on the same task, so a tool is judged on tool-attributable
tokens (a run's tokens minus the input of the baseline's first request, not the baseline's whole run: with no tools
the model improvises and Claude Code continues it, so a whole baseline run makes several requests and its total moves
by thousands of tokens) and model requests, as the geometric mean over tasks of per-task ratios against Backseat
Browser with a 90% bootstrap interval; `--repeats` defaults to 5.

### What `bench:agent` needs

`bench:agent` needs a model route in the environment (`ANTHROPIC_BASE_URL` and `ANTHROPIC_AUTH_TOKEN`, or
`CLAUDE_CODE_OAUTH_TOKEN`) and spends real quota: run it with a small `--repeats`, `--tools` and `--tasks` while
developing.

## Browser flags

The other tools' browsers start with `--disable-extensions`, because this machine registers Claude in Chrome
system-wide and a browser with a new profile would install it. Every browser the benchmarks start themselves
(`bench/compare` and `bench/agent`, Backseat Browser's included) also gets
`--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable` (`NO_HTTPS_UPGRADE_FLAG` in `e2e/harness.mjs`), as
Playwright's launches do, so a run on an http site does not depend on whether its https side answers. The end-to-end
browsers keep the upgrade on, to behave as the owner's does; their sites are on loopback addresses, which the browser
does not upgrade.

Each benchmark folder has its own README with the method: [bench/agent](../../bench/agent/README.md) and
[bench/compare](../../bench/compare/README.md).
