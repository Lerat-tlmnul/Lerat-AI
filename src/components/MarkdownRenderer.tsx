import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url, 'https://example.com');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-zinc-200/75 dark:bg-zinc-800/90 text-zinc-900 dark:text-zinc-100 font-mono text-[0.85em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-zinc-950 dark:text-white">
          {renderInline(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="opacity-65">
          {token.slice(2, -2)}
        </del>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1), `${key}-i`)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeUrl(linkMatch[2])) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2 hover:opacity-80 transition-opacity"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950 text-zinc-100">
      <div className="flex items-center justify-between px-3.5 py-2 bg-zinc-900/90 border-b border-zinc-800/80 text-xs text-zinc-400">
        <span className="font-mono lowercase tracking-tight">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          aria-label="Copier le code"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Copié</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copier</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
}

interface BlockSegment {
  type: 'text' | 'code';
  content: string;
  language?: string;
}

function splitCodeBlocks(input: string): BlockSegment[] {
  const segments: BlockSegment[] = [];
  const lines = input.split('\n');
  let inCode = false;
  let currentLang = '';
  let buffer: string[] = [];

  for (const line of lines) {
    const trimmed = line.trimStart();
    if (!inCode && trimmed.startsWith('```')) {
      if (buffer.length > 0) {
        segments.push({ type: 'text', content: buffer.join('\n') });
        buffer = [];
      }
      inCode = true;
      currentLang = trimmed.slice(3).trim();
    } else if (inCode && trimmed.startsWith('```')) {
      segments.push({
        type: 'code',
        language: currentLang,
        content: buffer.join('\n'),
      });
      buffer = [];
      inCode = false;
      currentLang = '';
    } else {
      buffer.push(line);
    }
  }

  if (buffer.length > 0) {
    if (inCode) {
      segments.push({
        type: 'code',
        language: currentLang,
        content: buffer.join('\n'),
      });
    } else {
      segments.push({ type: 'text', content: buffer.join('\n') });
    }
  }

  return segments;
}

function renderTextSegment(text: string, segIdx: number): React.ReactNode {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const body = renderInline(headingMatch[2], `h-${segIdx}-${i}`);
      if (level === 1) {
        elements.push(
          <h1
            key={`h-${segIdx}-${i}`}
            className="font-display text-xl font-semibold tracking-tight text-zinc-950 dark:text-white mt-5 mb-2 first:mt-0"
          >
            {body}
          </h1>
        );
      } else if (level === 2) {
        elements.push(
          <h2
            key={`h-${segIdx}-${i}`}
            className="font-display text-lg font-semibold tracking-tight text-zinc-950 dark:text-white mt-4 mb-2 first:mt-0"
          >
            {body}
          </h2>
        );
      } else {
        elements.push(
          <h3
            key={`h-${segIdx}-${i}`}
            className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100 mt-3.5 mb-1.5 first:mt-0"
          >
            {body}
          </h3>
        );
      }
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      elements.push(
        <hr
          key={`hr-${segIdx}-${i}`}
          className="my-4 border-zinc-200 dark:border-zinc-800"
        />
      );
      i++;
      continue;
    }

    // Markdown table
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|/.test(lines[i + 1].trim())
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(line);
      i += 2; // skip header & separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      elements.push(
        <div
          key={`tbl-${segIdx}-${i}`}
          className="my-3 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800"
        >
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/70">
                {headers.map((h, colIdx) => (
                  <th
                    key={colIdx}
                    className="px-3.5 py-2 font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap"
                  >
                    {renderInline(h, `th-${segIdx}-${i}-${colIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {rows.map((row, rowIdx) => (
                <tr key={rowIdx}>
                  {row.map((cell, colIdx) => (
                    <td
                      key={colIdx}
                      className="px-3.5 py-2 text-zinc-700 dark:text-zinc-300 tabular-nums"
                    >
                      {renderInline(cell, `td-${segIdx}-${i}-${rowIdx}-${colIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      elements.push(
        <blockquote
          key={`bq-${segIdx}-${i}`}
          className="my-3 px-4 py-2.5 rounded-xl bg-zinc-100/80 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300 text-[14.5px]"
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx} className={qIdx > 0 ? 'mt-1.5' : undefined}>
              {renderInline(ql, `bq-${segIdx}-${i}-${qIdx}`)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      elements.push(
        <ul
          key={`ul-${segIdx}-${i}`}
          className="my-2.5 pl-5 list-disc space-y-1.5 marker:text-zinc-400 dark:marker:text-zinc-500"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item, `uli-${segIdx}-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol
          key={`ol-${segIdx}-${i}`}
          className="my-2.5 pl-5 list-decimal space-y-1.5 marker:text-zinc-500 dark:marker:text-zinc-400 marker:font-mono marker:text-xs"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item, `oli-${segIdx}-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Standard paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s+|[-*+]\s+|\d+\.\s+|>\s?|-{3,}$|\*{3,}$)/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('|')
    ) {
      paraLines.push(lines[i]);
      i++;
    }

    elements.push(
      <p key={`p-${segIdx}-${i}`} className="my-2.5 first:mt-0 last:mb-0 leading-[1.68]">
        {paraLines.map((pl, pIdx) => (
          <React.Fragment key={pIdx}>
            {pIdx > 0 && <br />}
            {renderInline(pl, `pl-${segIdx}-${i}-${pIdx}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return elements;
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const segments = splitCodeBlocks(content);

  return (
    <div className="text-[15px] text-zinc-800 dark:text-zinc-200 break-words">
      {segments.map((seg, idx) =>
        seg.type === 'code' ? (
          <CodeBlock
            key={`seg-${idx}`}
            language={seg.language ?? ''}
            code={seg.content}
          />
        ) : (
          <React.Fragment key={`seg-${idx}`}>
            {renderTextSegment(seg.content, idx)}
          </React.Fragment>
        )
      )}
    </div>
  );
}
