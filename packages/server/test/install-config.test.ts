import { readFile } from 'node:fs/promises';

import { parse as parseToml } from 'smol-toml';
import { describe, expect, it } from 'vitest';

import {
  addClaudeServer,
  addCodexServer,
  ensureCodexToolTimeout,
  removeClaudeServer,
  removeCodexServer,
  type McpCommand,
} from '../src/install-config.js';

const command: McpCommand = {
  command: '/home/owner/.nvm/versions/node/v26.13.1/bin/node',
  args: ['/home/owner/src/backseat-browser/packages/server/dist/cli.js', 'mcp'],
};

const codexFixture = await readFile(new URL('./fixtures/codex-config.toml', import.meta.url), 'utf8');
const claudeFixture = await readFile(new URL('./fixtures/claude-config.json', import.meta.url), 'utf8');

const codexEntry = `[mcp_servers.backseat-browser]
command = "/home/owner/.nvm/versions/node/v26.13.1/bin/node"
args = ["/home/owner/src/backseat-browser/packages/server/dist/cli.js", "mcp"]
tool_timeout_sec = 330
`;

describe('Claude Code config editing', () => {
  it('keeps every existing key and adds one stdio server', () => {
    const updated = addClaudeServer(claudeFixture, command);

    expect(JSON.parse(updated)).toEqual({
      projects: { '/work': { allowedTools: ['Read'] } },
      mcpServers: {
        other: { type: 'stdio', command: 'other-mcp', args: [] },
        'backseat-browser': {
          type: 'stdio',
          command: command.command,
          args: command.args,
          env: {},
        },
      },
    });
    expect(addClaudeServer(updated, command)).toBe(updated);
  });

  it('removes only its server and leaves the rest of the file', () => {
    const source = addClaudeServer(
      `${JSON.stringify({ projects: { keep: true }, mcpServers: { other: { command: 'other' } } }, null, 2)}\n`,
      command,
    );

    expect(JSON.parse(removeClaudeServer(source))).toEqual({
      projects: { keep: true },
      mcpServers: { other: { command: 'other' } },
    });
  });

  it('refuses to replace a non-object mcpServers value', () => {
    expect(() => addClaudeServer('{"mcpServers": []}\n', command)).toThrow('mcpServers must be an object');
  });
});

describe('Codex config editing', () => {
  it('adds one TOML table without reordering or dropping comments and servers', () => {
    const updated = addCodexServer(codexFixture, command);

    expect(updated).toBe(`${codexFixture}\n${codexEntry}`);
    expect(addCodexServer(updated, command)).toBe(updated);
    expect(updated.match(/^\[mcp_servers\.backseat-browser\]$/gm)).toHaveLength(1);
  });

  it('replaces its old table in place and removes its nested tables', () => {
    const source = `# before
[first]
value = 1

# old backseat-browser
[mcp_servers.backseat-browser]
command = "/old/node"
args = ["/old/cli.js", "mcp"]

[mcp_servers.backseat-browser.env]
OLD = "yes"

# after
[last]
value = 2
`;

    const updated = addCodexServer(source, command);

    expect(updated).toBe(`# before
[first]
value = 1

${codexEntry}
# after
[last]
value = 2
`);
  });

  it('removes only its table and nested tables', () => {
    const source = addCodexServer(codexFixture, command);
    const nested = source.replace(
      '\n[ui]',
      '\n[mcp_servers.backseat-browser.env]\nOLD = "yes"\n\n[ui]',
    );

    expect(removeCodexServer(nested)).toBe(codexFixture);
  });

  it('escapes paths as TOML strings', () => {
    const updated = addCodexServer('', {
      command: '/path/with "quotes"/node',
      args: ['/path/with \\ backslash/cli.js', 'mcp'],
    });

    expect(updated).toContain('command = "/path/with \\"quotes\\"/node"');
    expect(updated).toContain('args = ["/path/with \\\\ backslash/cli.js", "mcp"]');
  });

  it('escapes ASCII DEL so the generated TOML parses with smol-toml', () => {
    const updated = addCodexServer('', {
      command: '/path/with\u007fdel/node',
      args: ['/path/with\u007fdel/cli.js', 'mcp'],
    });

    expect(parseToml(updated)).toEqual({
      mcp_servers: {
        'backseat-browser': {
          command: '/path/with\u007fdel/node',
          args: ['/path/with\u007fdel/cli.js', 'mcp'],
          tool_timeout_sec: 330,
        },
      },
    });
  });
});

describe('the timeout key after `codex mcp add`', () => {
  const added = '# keep\nmodel = "x"\n\n[mcp_servers.backseat-browser]\ncommand = "/h/backseat-browser"\nargs = ["mcp"]\n\n[ui]\nshow_tooltips = true\n';

  it('goes in after the last key of the table and leaves every other byte', () => {
    expect(ensureCodexToolTimeout(added)).toBe(added.replace('args = ["mcp"]\n', 'args = ["mcp"]\ntool_timeout_sec = 330\n'));
    expect(parseToml(ensureCodexToolTimeout(added)).mcp_servers).toEqual({ 'backseat-browser': { command: '/h/backseat-browser', args: ['mcp'], tool_timeout_sec: 330 } });
  });

  it('is a no-op when the key is there, the table is missing, or another table has the key', () => {
    const has = added.replace('args = ["mcp"]\n', 'args = ["mcp"]\ntool_timeout_sec = 90\n');
    expect(ensureCodexToolTimeout(has)).toBe(has);
    expect(ensureCodexToolTimeout(ensureCodexToolTimeout(added))).toBe(ensureCodexToolTimeout(added));
    expect(ensureCodexToolTimeout('[mcp_servers.other]\ncommand = "o"\n')).toBe('[mcp_servers.other]\ncommand = "o"\n');
    const elsewhere = '[mcp_servers.other]\ntool_timeout_sec = 5\n\n[mcp_servers.backseat-browser]\ncommand = "c"';
    expect(ensureCodexToolTimeout(elsewhere)).toBe('[mcp_servers.other]\ntool_timeout_sec = 5\n\n[mcp_servers.backseat-browser]\ncommand = "c"\ntool_timeout_sec = 330\n');
  });

  it('stays out of a nested table and a multi-line value', () => {
    const nested = '[mcp_servers.backseat-browser]\ncommand = "c"\nargs = [\n  "mcp",\n]\n[mcp_servers.backseat-browser.env]\nA = "1"\n';
    expect(ensureCodexToolTimeout(nested)).toBe('[mcp_servers.backseat-browser]\ncommand = "c"\nargs = [\n  "mcp",\n]\ntool_timeout_sec = 330\n[mcp_servers.backseat-browser.env]\nA = "1"\n');
  });
});
