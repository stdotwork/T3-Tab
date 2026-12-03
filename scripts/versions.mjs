// The places a release version is written, shared by `check-versions.mjs` and `set-version.mjs`.
//
// Every package.json carries the full version (`0.2.0` or `0.2.0-rc.1`). The extension manifest's `version` is the
// browser's own format, up to four dot-separated integers, so it carries only the numeric part (`0.2.0`).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** `1.2.3` or `1.2.3-rc.1`: no `v`, no build metadata. */
export const VERSION = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$/;

/** The numeric part, which is what the browser accepts as an extension version. */
export const numericPart = (version) => version.replace(/-.*$/, '');

const packageFiles = ['package.json', 'packages/extension/package.json', 'packages/helper/package.json', 'packages/protocol/package.json', 'packages/server/package.json'];

/** Each place: where it is, what it holds, and how to write a version into it. `expected(version)` is what it must hold. */
export const places = [
  ...packageFiles.map((file) => ({
    file,
    expected: (version) => version,
    read: (text) => JSON.parse(text).version,
    // The first "version" key of a package.json is the package's own; editing the text keeps the file's formatting.
    write: (text, value) => text.replace(/^(\s*"version":\s*")[^"]*(")/m, `$1${value}$2`),
  })),
  {
    file: 'packages/extension/src/manifest.ts',
    expected: numericPart,
    read: (text) => /^\s*version: '([^']*)'/m.exec(text)?.[1],
    write: (text, value) => text.replace(/^(\s*version: ')[^']*(')/m, `$1${value}$2`),
  },
  {
    file: 'packages/server/src/mcp.ts',
    expected: (version) => version,
    read: (text) => /new McpServer\(\{ name: 'backseat-browser', version: '([^']*)' \}\)/.exec(text)?.[1],
    write: (text, value) => text.replace(/(new McpServer\(\{ name: 'backseat-browser', version: ')[^']*(' \}\))/, `$1${value}$2`),
  },
];

export const readText = (file) => readFileSync(join(root, file), 'utf8');
export const writeText = (file, text) => writeFileSync(join(root, file), text);
