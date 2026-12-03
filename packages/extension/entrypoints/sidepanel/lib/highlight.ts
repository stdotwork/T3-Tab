/**
 * Syntax highlighting with Shiki's fine-grained core and its JavaScript regex engine (no WebAssembly, so the extension's
 * default content security policy is enough). Loaded only when a reply holds a fenced code block in a language the panel
 * knows; each grammar is its own file, fetched from the extension's own package when a block first needs it.
 *
 * The colours are not a Shiki theme: Shiki's CSS-variables theme paints each kind of token with a variable, and
 * `styles.css` gives those variables values made from the panel's theme roles, so every theme and both schemes work.
 */
import { createCssVariablesTheme, createHighlighterCore, type HighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';

import type { CodeLanguage } from './code-language';

/** The prefix of the colour variables (`--code-token-keyword` and so on); `styles.css` defines them. */
const THEME = createCssVariablesTheme({ name: 'backseatbrowser', variablePrefix: '--code-', fontStyle: false });

const GRAMMARS: Record<CodeLanguage, () => Promise<{ default: unknown }>> = {
  bash: () => import('shiki/langs/bash.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  java: () => import('shiki/langs/java.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  jsonc: () => import('shiki/langs/jsonc.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  rust: () => import('shiki/langs/rust.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  toml: () => import('shiki/langs/toml.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  xml: () => import('shiki/langs/xml.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
};

/** One run of code in one colour: `color` is a CSS value (a variable) or undefined for the block's own text colour. */
export interface CodeToken {
  content: string;
  color: string | undefined;
}

let highlighter: Promise<HighlighterCore> | undefined;
const loaded = new Map<CodeLanguage, Promise<void>>();

function core(): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({ themes: [THEME], langs: [], engine: createJavaScriptRegexEngine() });
  return highlighter;
}

/** The code split into lines of coloured runs. Rejects when the grammar cannot be loaded or the code cannot be parsed. */
export async function highlightLines(code: string, language: CodeLanguage): Promise<CodeToken[][]> {
  const shiki = await core();
  let ready = loaded.get(language);
  if (ready === undefined) {
    ready = GRAMMARS[language]().then((grammar) => shiki.loadLanguage(grammar.default as never));
    // A grammar that failed to load is tried again by the next block.
    ready.catch(() => loaded.delete(language));
    loaded.set(language, ready);
  }
  await ready;
  const { tokens } = shiki.codeToTokens(code, { lang: language, theme: 'backseatbrowser' });
  return tokens.map((line) => line.map((token) => ({ content: token.content, color: token.color })));
}
