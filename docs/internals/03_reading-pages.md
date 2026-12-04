# Reading pages

How `read` and `find` turn a page into lines: where the text comes from, how long lines and replies may be, how links,
live regions and long lists are printed, and how diffs and outlines keep replies short. Loads, which reply with the
page too, are in [tabs and loads](./04_tabs-and-loads.md); redaction is in
[secrets and redaction](./06_secrets-and-redaction.md).

## How a read is built

`read` builds its text in the daemon from the accessibility tree the extension fetches over `chrome.debugger`
(`Accessibility.getFullAXTree`), trimmed in the extension to what the reader prints (`packages/extension/src/ax.ts`).
The reader is in `packages/server/src/reader`: `format.ts` turns the tree into lines with refs, `refs.ts` keeps a ref
stable for an element until the tab's document is replaced, `smart-diff.ts` is the line diff, `find.ts` the search,
`outline.ts` the outline of a long page, and `page.ts` puts a reply together and caps it at 12,000 characters. Diff
baselines are kept per MCP server process, so two agents reading the same tab do not take each other's diffs. A reply
starts with `tab <id>: <title> — <url>`; when the session last saw that same title and address for the tab, it starts
with `tab <id>` alone.

## Cut for display, never for search

Text is cut for display, never for search. The extension keeps each name up to 8,000 characters (2 MB a page, then 300
each) and drops the line-wrap boxes the reader never prints; the reader prints a line of text up to 1,000 and a name
up to 160, and `find` searches all of it and prints a window around the match. A run of text longer than a line is
split into lines of up to 1,000 between its pieces (text nodes, links, text-level elements); only one piece longer
than a line is cut. `find` prints only the lines that match: one up to 200 characters whole, a longer one 80
characters either side of its match. A match shorter than 100 characters (a price, a label, a button) also keeps the
one line before it, which says whose it is, up to 120 characters (a longer one keeps its start); a longer match
(prose) stands alone, nothing after a match is printed, and there are no separators. Every cut ends in `…`.

A link shows its address (`→ /path`, relative on its own site) when another link of the same name goes elsewhere, when
it has no name, when it is the element a `ref` read asks for, and on its own line in `find` (a match, or the line kept
before one: a card's cut title is often whole in its address).

With `depth` (accepted, not listed), an element with more inside ends in `…`.

## `find`

`find` matches case-insensitive literal text by default. Passing `regex: true` (accepted, not listed) opts into a
regular expression of at most 200 characters; it runs in a worker that is terminated after 500 ms. It prints the first
20 matches and says how many more there were (`(N more matches; narrow the query)`).

What `find` prints for each match is under [Cut for display, never for search](#cut-for-display-never-for-search).

## Frames

`read` returns the main frame's document and same-origin child frames. `Accessibility.getFullAXTree` does not include
child-frame content, so `addSameOriginFrames` (`packages/extension/src/page.ts`) fetches each child frame of the
approved origin, up to 20, walking down only through such frames, and drops one that navigated during the fetch. A
child frame of another origin, or one the browser cannot name (a sandboxed frame), is left out with one line
`frame omitted: <origin>` in its place (`restrictToOriginFrames` in `packages/extension/src/ax.ts`). Screenshots are
not filtered for iframes.

## The default view

The default view shows the page's text as well as its elements and headings (`format.ts`): paragraphs, list items, and
a table row of text cells as one line with its cells apart by `|`.

### Links in text

A link inside running text (its parent holds text of its own) is written into that line as `[name](e12)`, with the ref
its own line would carry (and its address, `[name](e12 → /path)`, only where its name is ambiguous, in `find` too),
when the line is prose: it does not start with a link, and the letters and digits outside its links are at least as
many as those in its links. Otherwise (a story line on a news site, a menu with `|` between its links, a product's
link and the line about it) the links print on lines of their own as before, between the text around them. Text lines
and headings escape `[`, `]` and `\` with a backslash (a link's name inside its mark too), so a page that writes
`[Cancel](e3)` or names a link `Continue](e3)` cannot pass for a mark; a printed text line is a JSON string, so the
escape shows doubled (`\\[Cancel\\](e3)`), and `LINK_MARK` in `format.ts` finds the real marks. `find` searches the
address of every link written into text as well, so a search for an address finds a link in text; a matching text line
shows those addresses only when the query matched in one of them, and otherwise prints as a read does.

### Joining text

The text of a block is run together while it fits on one 1,000-character line: with no space added where it flows as
one line (the parent holds text of its own, or both pieces are text-level elements such as `<em>` or `<sub>`), because
Chromium keeps the real spaces of inline text in the text (`$<span>1,284</span>.50` is `"$1,284.50"`); with a space
between boxes side by side, such as flex items or block `<div>`s, which Chromium gives no space between
(`"Price $5"`); a line break is a space. A box of its own is apart from the text beside it even where the parent holds
text of its own: `<b style="display:block">Title</b><span>★★★★★</span>` is `"Title ★★★★★"`, and a flex link
`Cart <i>0</i>` is `"Cart 0"`, which then only repeats the link's name and is left out. The accessibility tree does not
say how an element is laid out, so a read also takes the computed `display` of the page's elements in one
`DOMSnapshot.captureSnapshot` (`boxElements` in `packages/extension/src/ax.ts`), and the extension marks each node whose
element is block-level (a flex or grid item, a float and a positioned element compute to that too) or a table part as
`box`. An inline block is not marked, so it flows with its parent's text (`$<span style="display:inline-block">1,284</span>.50`
is still `"$1,284.50"`). Only those node ids leave the snapshot. When the browser cannot take it, text joins as the
tree alone shows it. Each node's text is built once and never past a line, so a page of many small
text nodes (highlighted code) reads in time proportional to its size. Separators with no letter or digit (`|`, `(`)
and icon-font glyphs are left out, and so is text inside a field that only repeats the field's value (an editable
combobox's text).

### Live regions and dialogs

A live region (`alert`, `status`, `log` or `aria-live`) and a dialog always print; an `alert` or `status` that says
one short thing is one line with no ref, `alert "Incorrect username or password."`, and an empty one prints nothing.

### The text budget

Text is held to `TEXT_BUDGET` (4,000 characters, `page.ts`) and gets only the room the 12,000-character cap leaves
after every element and heading, so text never pushes an element past the cut. Within it, the text of live regions and
dialogs comes first (a `log` from its newest entry back, others from their start), then the page's `main` or
`article`, then the rest. What is left out is said in one last line, `(N text lines left out, M characters, K links in
them: find searches them, read a ref for one part, all for the whole page)` (the links part only when there are some),
which stays even when the reply is cut; the whole reply, notes included, stays within the cap. A `ref` read and `all`
have no text budget, only the cap.

### Images with `all`

With `all`, images are also listed with a ref, named or not, so they can be hovered or clicked.

## Diffs

The diff baseline holds every line, text left out included; a diff's text lines are held to the same budget and to the
room its other lines leave, live-region and dialog lines (judged on both sides of the diff) first, with the same kind
of note.

A run of removed lines in a diff (`packages/server/src/reader/removed-runs.ts`), such as the options of a combobox
that closed or the rows a filter took away, prints in full only while it holds fewer than `REMOVED_RUN` (8) lines that
may be counted; otherwise those lines become one line at the place and indent of the first,
`-  (56 lines removed: "Alabama", … "Wyoming")`, naming the first and last by their name or text (40 characters at
most). Within a run, the old line of a changed element (its ref is on an added line of the same hunk), a field
(`FIELDS` in `outline.ts`) and every line of a live region or a dialog (`vitalLines`, kept with the baseline) always
print, so an error that went or a field that went shows. Added lines always print whole, and every diff counts its
runs, `all` and ref reads included.

## Folded lists

Long lists of links or buttons give way to the page's text (`renderView` and `collapseGroups` in `format.ts`). A group
is the outermost node below the page whose lines hold at least 8 links, buttons, menu items, tabs, options, tree items
or disclosure triangles, no heading, field, live region or dialog, and no more characters of text than of elements: a
sidebar, a menu bar, a footer, a table of files, a browser-compatibility table.

When the default view's elements and `TEXT_BUDGET` characters of its text (or all of it, if less) would not fit under
the cap with the notes' room, groups fold to one line each until they do: first those around the content (in a
`navigation`, `banner`, `contentinfo` or `complementary` landmark, or outside `main` and `article` on a page that has
one), then the rest, largest first. A group in the content folds only when at least 1,000 characters of text lie
outside it, so a page that is mostly its links (a news site's stories, search results) keeps them, and a cut at the
cap still shows the first (a view that is still over 7,000 characters is outlined instead, below, and keeps only the
first 40 links).

The folded line is the group's own line, or a ref for its node, then the count and the first names: `e14 navigation
"Docs sidebar" (66 links, 5 buttons; read e14): "Getting Started", "Installation", …`, and the last name too when it
moves on (`Next`, `More`, `Older`, `»`). The text a folded list held counts in the note on what was left out. Reading
that ref lists them with the refs they already had, and `find` searches them. Only the default view of a whole page
folds; a `ref` read, `depth`, `all`, `find` and diffs do not, and the diff baseline holds every line.

## Outlines of long pages

A long page is outlined (`packages/server/src/reader/outline.ts`). When the default view of a whole page, folded and
held to the text budget as above, is over `OUTLINE_AT` (7,000 characters, measured as a plain `read` would send it,
whatever room an `act` reply that opened tabs leaves), a `read` (also `read` with a `url`) or an `act` reply that
shows the whole page sends its outline instead:

- every heading, landmark and other named container;
- every field;
- everything inside a form or search landmark, its text too (labels, hints, an error under a field);
- a button among the three elements after a field (a submit outside a form);
- live regions and dialogs whole;
- the first `OUTLINE_LINKS` (40) links, other buttons and other elements of the kinds a folded list holds, in page
  order (one left out takes the lines inside it, such as a story's heading inside its link, with it);
- the first `OUTLINE_TEXT` (1,500) characters of the text of `main` or `article` (list items' text included), in order
  until a line does not fit, or, on a page with neither, of the page's text, where past the last link kept only lines
  of 80 characters or more count (so the numbers, points and bylines of rows whose links went are left out too, and an
  article after the menus of an old page without landmarks keeps its start);
- and the long lists around the content folded to one line each, as above, while the lists in the content keep their
  first links.

It ends in one line, `(Outline of a long page: 141 links and 8 text lines left out, 2433 characters, 1 link in them.
find searches them, read a ref for one part, full for the whole view)`, and is sent only when it is at most
`OUTLINE_MAX_SHARE` (three quarters) of the view. A load's reply keeps its own rule (a page over `LOAD_REPLY_MAX` is
left out), and `read` with `full`, a `ref` read, `depth`, `all`, `find` and diffs are never outlined: after an outline
and a "No changes", `full` gets the default view. The diff baseline still holds every line, so a later read's diff is
against the whole page.
