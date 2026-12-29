/**
 * Minimal, dependency-free rich-text renderer for chat messages.
 * Supports fenced code blocks, inline code and **bold**. Everything is
 * rendered as React nodes — no dangerouslySetInnerHTML, so no XSS surface.
 */
import { useState, type ReactNode } from 'react';

type Segment = { kind: 'text'; text: string } | { kind: 'code'; lang: string; code: string };

const FENCE = /```([^\n`]*)\n([\s\S]*?)(?:```|$)/g;
const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/g;

function splitSegments(text: string): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  FENCE.lastIndex = 0;

  while ((match = FENCE.exec(text)) !== null) {
    if (match.index > cursor) segments.push({ kind: 'text', text: text.slice(cursor, match.index) });
    segments.push({ kind: 'code', lang: match[1].trim(), code: match[2] });
    cursor = FENCE.lastIndex;
  }
  if (cursor < text.length) segments.push({ kind: 'text', text: text.slice(cursor) });
  return segments;
}

function renderInline(text: string, prefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  INLINE.lastIndex = 0;

  while ((match = INLINE.exec(text)) !== null) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    if (token.startsWith('`')) {
      nodes.push(
        <code key={`${prefix}-i${index++}`} className="inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      nodes.push(<strong key={`${prefix}-b${index++}`}>{token.slice(2, -2)}</strong>);
    }
    cursor = INLINE.lastIndex;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = (): void => {
    void navigator.clipboard
      ?.writeText(code)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1400);
      })
      .catch(() => undefined);
  };

  return (
    <div className="code-block">
      <div className="code-block-head">
        <span className="code-lang">{lang || 'text'}</span>
        <button type="button" className="code-copy" onClick={copy}>
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre>
        <code>{code.replace(/\n$/, '')}</code>
      </pre>
    </div>
  );
}

export function RichText({ text }: { text: string }): ReactNode {
  const segments = splitSegments(text);
  return (
    <>
      {segments.map((segment, i) => {
        if (segment.kind === 'code') return <CodeBlock key={`seg-${i}`} lang={segment.lang} code={segment.code} />;
        const body = segment.text.replace(/^\n+|\n+$/g, '');
        if (!body) return null;
        return (
          <p key={`seg-${i}`} className="text-block">
            {renderInline(body, `seg-${i}`)}
          </p>
        );
      })}
    </>
  );
}
