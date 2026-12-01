/** Agent text as markdown with no remote images, so a reply cannot load anything by being shown. Loaded on first use. */
import { Children, isValidElement, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import CodeBlock from './CodeBlock';
import { fenceLanguage } from './lib/code-language';

const plugins = [remarkGfm];

export default function Markdown({ text }: { text: string }): ReactNode {
  return (
    <ReactMarkdown
      remarkPlugins={plugins}
      components={{
        img: ({ alt }) => <span className="md-image">{alt ?? 'image'}</span>,
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noreferrer noopener">
            {children}
          </a>
        ),
        // A fenced block arrives as a `pre` holding one `code` whose text is the code.
        pre: ({ children }) => {
          const only = Children.toArray(children)[0];
          if (isValidElement<{ className?: string; children?: ReactNode }>(only) && typeof only.props.children === 'string') {
            return <CodeBlock text={only.props.children} language={fenceLanguage(only.props.className)} />;
          }
          return <pre>{children}</pre>;
        },
        // A table scrolls inside its own box, so a wide one never widens the panel.
        table: ({ children }) => (
          <div className="md-table">
            <table>{children}</table>
          </div>
        ),
      }}
    >
      {text}
    </ReactMarkdown>
  );
}
