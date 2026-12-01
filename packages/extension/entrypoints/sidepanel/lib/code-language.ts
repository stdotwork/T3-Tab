/**
 * Which language a fenced code block names, and which of the highlighter's grammars draws it. Kept apart from the
 * highlighter so the panel can tell, without loading it, whether a block has anything to highlight.
 */

/** The grammars the panel ships (one file each in the highlighter's package, each loaded when a block needs it). */
export type CodeLanguage =
  | 'bash'
  | 'c'
  | 'css'
  | 'diff'
  | 'go'
  | 'html'
  | 'java'
  | 'javascript'
  | 'json'
  | 'jsonc'
  | 'jsx'
  | 'python'
  | 'rust'
  | 'sql'
  | 'toml'
  | 'tsx'
  | 'typescript'
  | 'xml'
  | 'yaml';

const ALIASES: Readonly<Record<string, CodeLanguage>> = {
  bash: 'bash',
  sh: 'bash',
  shell: 'bash',
  shellscript: 'bash',
  zsh: 'bash',
  console: 'bash',
  c: 'c',
  h: 'c',
  css: 'css',
  diff: 'diff',
  patch: 'diff',
  go: 'go',
  golang: 'go',
  html: 'html',
  htm: 'html',
  java: 'java',
  javascript: 'javascript',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  jsonc: 'jsonc',
  json5: 'jsonc',
  jsx: 'jsx',
  python: 'python',
  py: 'python',
  rust: 'rust',
  rs: 'rust',
  sql: 'sql',
  toml: 'toml',
  tsx: 'tsx',
  typescript: 'typescript',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  xml: 'xml',
  svg: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
};

/** More characters than this are shown as they are: highlighting a huge block would hold the panel up. */
export const HIGHLIGHT_MAX_CHARS = 20_000;

/** The name after `language-` in the class markdown gives a fenced block (`language-ts` is `ts`), or '' for none. */
export function fenceLanguage(className: string | readonly string[] | undefined): string {
  const names = typeof className === 'string' ? className.split(/\s+/) : (className ?? []);
  for (const name of names) if (name.startsWith('language-') && name.length > 9) return name.slice(9).toLowerCase();
  return '';
}

/** The grammar for a fence's language name, or undefined when the panel has none (the block is then shown plain). */
export function resolveLanguage(name: string): CodeLanguage | undefined {
  const known = Object.prototype.hasOwnProperty.call(ALIASES, name.toLowerCase()) ? ALIASES[name.toLowerCase()] : undefined;
  return known;
}

/** A fence's code without the line break the parser leaves at its end, which is not part of the code. */
export function fenceCode(text: string): string {
  return text.endsWith('\n') ? text.slice(0, -1) : text;
}
