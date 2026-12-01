/** A fenced code block in a reply: its language, a copy button and the code, coloured when the language is known. */
import { Check, Copy } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';

import { fenceCode, HIGHLIGHT_MAX_CHARS, resolveLanguage } from './lib/code-language';
import type { CodeToken } from './lib/highlight';

/** The colours' own file is fetched only here, so a reply with no code block never loads it. */
const loadHighlighter = (): Promise<typeof import('./lib/highlight')> => import('./lib/highlight');

function useHighlighted(code: string, language: string): CodeToken[][] | undefined {
  const [lines, setLines] = useState<CodeToken[][] | undefined>();
  const grammar = resolveLanguage(language);
  useEffect(() => {
    // The previous colours stay while a longer version of the same block (a reply still arriving) is drawn.
    if (grammar === undefined || code.length > HIGHLIGHT_MAX_CHARS) {
      setLines(undefined);
      return;
    }
    let current = true;
    loadHighlighter()
      .then((module) => module.highlightLines(code, grammar))
      .then((next) => {
        if (current) setLines(next);
      })
      // A grammar that will not load or a block it cannot parse stays plain: the code is shown either way.
      .catch(() => {
        if (current) setLines(undefined);
      });
    return () => {
      current = false;
    };
  }, [code, grammar]);
  return lines;
}

function CopyCode({ code }: { code: string }): ReactNode {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className="code-copy"
      aria-label={copied ? 'Copied' : 'Copy code'}
      title={copied ? 'Copied' : 'Copy code'}
      onClick={() => {
        navigator.clipboard.writeText(code).then(
          () => {
            setCopied(true);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setCopied(false), 1200);
          },
          () => undefined,
        );
      }}
    >
      {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
      {copied ? <span>Copied</span> : null}
    </button>
  );
}

export default function CodeBlock({ text, language }: { text: string; language: string }): ReactNode {
  const code = fenceCode(text);
  const lines = useHighlighted(code, language);
  return (
    <div className="code-block" data-language={language || undefined}>
      <div className="code-block-bar">
        <span className="code-lang">{language}</span>
        <CopyCode code={code} />
      </div>
      <pre tabIndex={0}>
        <code>
          {lines === undefined
            ? code
            : lines.map((line, index) => (
                <Fragment key={index}>
                  {index > 0 ? '\n' : null}
                  {line.map((token, at) => (token.color === undefined ? token.content : <span key={at} style={{ color: token.color }}>{token.content}</span>))}
                </Fragment>
              ))}
        </code>
      </pre>
    </div>
  );
}
