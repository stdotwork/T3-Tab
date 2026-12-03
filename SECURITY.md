# Security policy

## Reporting a vulnerability

Report it privately, not in a public issue or pull request: open this repository's
[Security tab](https://github.com/stdotwork/backseat-browser/security) and choose **Report a vulnerability**. Only you
and the maintainers can see the report.

Include what you found, how to reproduce it, the helper version (`backseat-browser --version`), the browser and
system, and what an attacker gains. A fix or proof of concept helps but is not needed. Please give us reasonable time
to fix it before you publish.

## Scope

- The browser extension: its permissions, the side panel, the site prompts and tab sharing.
- The helper: the background program, the browser link and the MCP server (`backseat-browser mcp`), including `setup`,
  `uninstall` and the files they write.
- Redaction of passwords and other secret values from what the tools send to an agent.
- Anything that lets a web page, or another user or machine, read or drive a tab without the owner's approval.

Backseat Browser protects the browser from websites and from other users or machines. It does not protect it from
programs running as you, which can already read your home folder and browser profile; a report that needs one (for
example to read `daemon.json`) is out of scope.

Known limits are written down: [what redaction does not cover](docs/internals/06_secrets-and-redaction.md#not-covered)
and [what the checks on T3 Code's connection do not prove](docs/internals/09_t3-code.md). A report that only repeats one
of them is not new, but tell us if you think a limit is wrong.

## Supported versions

There is no stable release yet. Fixes go to `main` and, once there is one, to the latest release.
