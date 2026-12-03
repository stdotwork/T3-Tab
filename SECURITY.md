# Security policy

## Reporting a vulnerability

Please report it privately, not in a public issue or pull request.

Use GitHub's private vulnerability reporting for this repository: open the
[Security tab](https://github.com/stdotwork/backseat-browser/security) and choose "Report a vulnerability". That opens a
private advisory that only you and the maintainers can see.

Include what you found, the steps to reproduce it, the Backseat Browser helper version (`backseat-browser --version`), the browser and
operating system, and what an attacker gains. You do not need a fix or a proof of concept, but they help.

Please give us a reasonable time to fix the problem before you publish it.

## What is in scope

- The browser extension: its permissions, the side panel, the per-site permission prompts and the tab sharing.
- The helper: the background daemon, the Chrome native host and the stdio MCP server (`backseat-browser mcp`), including
  the `setup` and `uninstall` commands and the files they write.
- Redaction of password and other secret values from what `read`, `find`, `act` and `tabs` send to an agent.
- Anything that lets a web page, or another user or machine, read or drive a browser tab without the owner's
  approval.

## Trust model

Backseat Browser protects the browser from websites and from other users or machines. It does not protect it from programs
running as the owner, which can already read the owner's home folder, browser profile and T3 Code's own data. A
report that needs a program running as the owner (for example one that reads `daemon.json` or edits the owner's
configuration files) is outside this model.

Some limits are known and written down: [Secrets and redaction](docs/internals/06_secrets-and-redaction.md#not-covered)
lists what redaction does not cover, and [T3 Code](docs/internals/09_t3-code.md) says what the checks on T3 Code's
connection do and do not prove. A report that only repeats one of those is not a new
vulnerability, but tell us if you think a limit is wrong.

## Supported versions

Backseat Browser has no stable release yet. Fixes go to the latest `main` and, once there is one, to the latest release.
Older builds are not patched.
