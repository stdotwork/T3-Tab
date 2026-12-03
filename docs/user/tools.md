# Tools reference

The MCP server (`backseat-browser mcp`, which an agent starts and talks to over standard input and output) gives an agent five tools. This page is for people wiring
Backseat Browser into an agent or reading an agent's transcript; agents get the same information from the tool
definitions.

Every tool takes an optional `tab` (a tab id from `tabs`). Without it, a tool uses the session's current tab, marked
`[current]` in `tabs list`: the tab the agent last opened or switched to, or that you handed it. Moving between tabs
yourself does not change it.

Every call is subject to [permissions](./permissions.md) and may wait for your answer to a prompt. An `act` call waits
up to 60 seconds for it; the other tools give up after 30 seconds, while the card stays up for 60 (see
[troubleshooting](./troubleshooting.md#a-call-waits-then-fails)). Set a client's tool timeout above 310 seconds.

## `tabs`

Lists and moves the session's tabs.

| `action` | Fields | What it does |
| --- | --- | --- |
| `list` (default) | | The session's tabs, with `[current]`, `[owner using]` and `[needs approval]` marks |
| `open` | `url` | Opens the address in a new tab of the session's group, behind your tab |
| `goto` | `url` | Loads the address in the tab (opens a tab when the session has none) |
| `back`, `forward`, `reload` | | Moves through the tab's history; `reload` never sends a form again |
| `switch` | `tab` | Makes the tab current and brings it to the front |
| `close` | `tab` | Closes the tab |

A load (`open`, `goto`, `back`, `forward`, `reload`) replies with the page as `read` would show it, or, for a page
over 4,000 characters, how long it is. `find` returns only matching lines instead.

## `read`

Reads a page as text: its elements with short refs (`e12`), its headings, and its text up to a budget. A later read of
the same tab returns only what changed.

| Field | What it does |
| --- | --- |
| `url` | Reads the session's tab at that address, or asks and opens one |
| `find` | Only the lines that hold this text (case-insensitive, up to 200 characters) |
| `ref` | Only this element and what is inside it |
| `full` | The whole view, not only what changed |
| `all` | All the page's text with no budget, and images with refs |

A reply is at most 12,000 characters. A long page is sent as an outline (headings, fields, forms and the first links)
that says what it left out; `find`, `ref` or `full` get the rest.

## `screenshot`

A JPEG of the tab's visible area. `maxEdge` caps the long edge in pixels (64 to 4096, default 1280). Screenshots are
not redacted.

## `act`

Runs `steps` in order and stops at the first that fails, then replies with what changed on the page. Up to 50 steps.

| `action` | Fields |
| --- | --- |
| `click`, `hover` | `ref` |
| `type` | `text`, optional `ref` |
| `fill` | `ref` and `text`; or `ref` and `secret: true`, and you type the value in the side panel |
| `select` | `ref`, `text` (the option) |
| `press` | `key`, such as `Enter`, `Escape` or `Control+A` |
| `scroll` | `ref`, or `dx` and `dy` |
| `wait` | `ms` (0 to 10000), or `text` to wait for |

```json
{ "steps": [
  { "action": "fill", "ref": "e7", "text": "Ada" },
  { "action": "fill", "ref": "e8", "secret": true },
  { "action": "click", "ref": "e9" }
] }
```

`press Enter` accepts a JavaScript dialog and `press Escape` dismisses it. The reply names any tabs the steps opened.
`find` returns only matching lines of the reply.

## `run_js`

Evaluates `expression` (an expression, or the body of an async function) in the page and returns the result as JSON.
It is for what the other tools do not cover, and asks before it runs unless the site is set to `allow`.

How each tool works inside is in [reading pages](../internals/03_reading-pages.md),
[tabs and loads](../internals/04_tabs-and-loads.md) and [actions](../internals/05_actions.md).
