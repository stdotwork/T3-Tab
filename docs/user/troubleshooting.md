# Troubleshooting

The side panel's setup card, and **Settings → General → Connections → Helper**, show what the connection to the
helper last ran into and what to do about it. The common cases:

## The panel says the helper is missing

Run the command the panel shows, in a terminal. The panel checks again every few seconds and needs no reload. If the
shell says `npx` or `node` is not found, install Node.js 20 or newer from <https://nodejs.org>. The test command also
needs `curl` and `tar`.

## The helper is not registered, or registered for another extension

Run the setup command again so it registers the helper for this browser. If the browser runs with its own
`--user-data-dir`, pass that folder to `setup` (see [install](./install.md#a-browser-with-its-own-profile-folder)).
If `setup` says it found no browser, name it with `--browser`.

## The helper or the extension is behind

The two must speak the same protocol version, and the panel says which one is older. If it is the helper, run the
setup command again; no reload is needed. If it is the extension, update or reload it on the browser's extensions page.

## After a rebuild, the panel closes or says it is still an old build

The panel reloads the extension by itself once when its build differs from the extension's background worker. If it
still says it is an old build, reload the extension on the extensions page.

## An agent says no browser is connected

Make sure the browser is open with the extension turned on; the browser starts the helper by itself. If the agent
still says so, open the side panel to see the helper's state. If the message
says the extension was refused, the helper and the extension are out of step: see above.

## An agent says the earlier session ended

The helper restarted, so the agent's tab group, approvals and shared tabs are gone. It can open tabs again, or you can
share one from the panel.

## A page cannot be read

Browser pages (`chrome:` and the like), other extensions' pages, `view-source:` addresses and the Chrome Web Store are
refused by every tool. Sharing is not offered for them either.

## "The browser upgraded the address to https and the https site did not answer"

The browser tries `https` before it loads an `http` address, and the load fails when the site does not answer on
`https` in time. The browser does this, not Backseat Browser. An extension that blocks requests gives the same error,
because the browser reports both the same way.

## A call waits, then fails

A prompt was waiting for your answer and timed out after 60 seconds, or was declined. The extension's
toolbar badge shows how many prompts are waiting; open the side panel to answer them. A card for another tab has a
**Go to tab** button.

## Which version do I have?

Run the helper's launcher with `--version` (on Linux, `~/.local/share/backseat-browser/backseat-browser --version`),
or look at `install.json` in the [helper folder](./install.md#2-install-the-helper).

Still stuck? [Open an issue](https://github.com/stdotwork/backseat-browser/issues/new/choose) with the browser, system,
helper version and the panel's message. Do not post passwords or private page content.
