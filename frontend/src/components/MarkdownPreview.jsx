import React from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { Clock } from 'lucide-react';

const TIMESTAMP_URL_PATTERN = /^timestamp:(\d+)$/;

function safeUrlTransform(url) {
  if (typeof url === 'string' && TIMESTAMP_URL_PATTERN.test(url.trim())) {
    return url.trim();
  }
  return defaultUrlTransform(url);
}

export default function MarkdownPreview({ content, onTimestampClick, className = '' }) {
  if (!content || !content.trim()) {
    return (
      <div className={`text-sm italic text-botanical-soft py-6 px-2 ${className}`}>
        Nothing written yet. Switch to Edit or Split mode to begin taking notes.
      </div>
    );
  }

  return (
    <div className={`lt-markdown ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        urlTransform={safeUrlTransform}
        components={{
          a({ href, children, ...props }) {
            const match = typeof href === 'string' ? href.trim().match(TIMESTAMP_URL_PATTERN) : null;
            if (match) {
              const seconds = Number(match[1]);
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (onTimestampClick) onTimestampClick(seconds);
                  }}
                  className="inline-flex items-center gap-1 rounded bg-sage/80 border border-sage-border px-1.5 py-0.5 text-xs font-mono font-medium text-botanical-deep hover:bg-primary hover:text-primary-fg transition-colors align-baseline mx-0.5"
                  title={`Jump to ${seconds}s in video`}
                >
                  <Clock className="w-3 h-3" />
                  {children}
                </button>
              );
            }

            return (
              <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
                {children}
              </a>
            );
          },
          input({ type, checked, ...props }) {
            if (type === 'checkbox') {
              return <input type="checkbox" checked={Boolean(checked)} readOnly {...props} />;
            }
            return <input type={type} {...props} />;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
