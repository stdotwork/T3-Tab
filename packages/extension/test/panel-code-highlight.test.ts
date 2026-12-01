import { describe, expect, it } from 'vitest';

import { fenceCode, fenceLanguage, resolveLanguage, type CodeLanguage } from '../entrypoints/sidepanel/lib/code-language';
import { highlightLines } from '../entrypoints/sidepanel/lib/highlight';

describe('fenced code languages', () => {
  it('reads the language from the class markdown gives a fence', () => {
    expect(fenceLanguage('language-ts')).toBe('ts');
    expect(fenceLanguage(['foo', 'language-Rust'])).toBe('rust');
    expect(fenceLanguage('language-')).toBe('');
    expect(fenceLanguage(undefined)).toBe('');
    expect(fenceLanguage('hljs')).toBe('');
  });

  it('maps names and aliases to a grammar, and nothing else', () => {
    expect(resolveLanguage('ts')).toBe('typescript');
    expect(resolveLanguage('SH')).toBe('bash');
    expect(resolveLanguage('yml')).toBe('yaml');
    expect(resolveLanguage('klingon')).toBeUndefined();
    // Names on Object.prototype are not languages.
    expect(resolveLanguage('constructor')).toBeUndefined();
    expect(resolveLanguage('__proto__')).toBeUndefined();
    expect(resolveLanguage('')).toBeUndefined();
  });

  it('drops only the line break the parser leaves after the code', () => {
    expect(fenceCode('a\nb\n')).toBe('a\nb');
    expect(fenceCode('a\n\n')).toBe('a\n');
    expect(fenceCode('a')).toBe('a');
  });
});

describe('highlighting', () => {
  it('keeps the code exactly and colours with the panel variables only', async () => {
    const code = 'const total: number = items.length; // count\nreturn "done";';
    const lines = await highlightLines(code, 'typescript');
    expect(lines.map((line) => line.map((token) => token.content).join('')).join('\n')).toBe(code);
    const colours = new Set(lines.flat().map((token) => token.color));
    expect(colours.size).toBeGreaterThan(2);
    for (const colour of colours) if (colour !== undefined) expect(colour).toMatch(/^var\(--code-[a-z-]+\)$/);
    const comment = lines.flat().find((token) => token.content.includes('// count'));
    expect(comment?.color).toBe('var(--code-token-comment)');
  });

  it('draws every language the panel lists', async () => {
    const samples: Record<CodeLanguage, string> = {
      bash: 'echo "hi" | grep h',
      c: 'int main(void) { return 0; }',
      css: 'a { color: red; }',
      diff: '-old\n+new',
      go: 'func main() {}',
      html: '<div class="a">x</div>',
      java: 'class A { int b = 1; }',
      javascript: 'let a = 1;',
      json: '{"a": [1, true]}',
      jsonc: '{"a": 1 /* c */}',
      jsx: 'const a = <b c="d" />;',
      python: 'def f(a):\n    return a',
      rust: 'fn main() { let a = 1; }',
      sql: 'select a from b where c = 1;',
      toml: 'a = 1\n[b]\nc = "d"',
      tsx: 'const a = <b c="d" />;',
      typescript: 'let a: number = 1;',
      xml: '<a b="c"/>',
      yaml: 'a:\n  - b\n  - c: d',
    };
    for (const [language, code] of Object.entries(samples) as [CodeLanguage, string][]) {
      const lines = await highlightLines(code, language);
      expect(lines.map((line) => line.map((token) => token.content).join('')).join('\n'), language).toBe(code);
      expect(lines.flat().some((token) => token.color !== undefined), language).toBe(true);
    }
  });
});
