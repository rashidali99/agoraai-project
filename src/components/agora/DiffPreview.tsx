'use client';

import React from 'react';
import { DiffLine } from '@/lib/types';

interface DiffPreviewProps {
  lines: DiffLine[];
  /**
   * If provided, truncate at this many lines and show a "... N more lines"
   * row at the bottom. Caller opts out of truncation by omitting this.
   */
  maxLines?: number;
  /** Max visible height of the scroll region. Defaults to ~400px. */
  maxHeight?: number;
}

/**
 * A scrollable diff viewer. The scroll container is a plain `overflow-auto`
 * div so parents that clip with `overflow-hidden` (eg. framer-motion height
 * animations) don't break internal scrolling.
 */
export function DiffPreview({ lines, maxLines, maxHeight = 400 }: DiffPreviewProps) {
  const displayLines = maxLines ? lines.slice(0, maxLines) : lines;
  const hasMore = maxLines && lines.length > maxLines;
  const added = lines.filter((l) => l.type === 'add').length;
  const removed = lines.filter((l) => l.type === 'remove').length;

  return (
    <div className="rounded-lg border border-border bg-background/40 overflow-hidden">
      {/* Diff header with line counts */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-card/40 text-xs font-mono text-muted-foreground">
        <span>
          <span className="text-primary">+{added}</span>{' '}
          <span className="text-red-400">-{removed}</span>{' '}
          <span className="text-muted-foreground/60">/ {lines.length} lines</span>
        </span>
        <span className="opacity-60">scroll ↕</span>
      </div>

      {/* Native scroll container */}
      <div
        className="overflow-auto agora-scroll"
        style={{ maxHeight: `${maxHeight}px` }}
      >
        <div className="font-mono text-xs">
          {displayLines.map((line, i) => (
            <div
              key={i}
              className={`flex items-start px-3 py-0.5 leading-5 ${
                line.type === 'add'
                  ? 'diff-line-add'
                  : line.type === 'remove'
                  ? 'diff-line-remove'
                  : 'diff-line-context'
              }`}
            >
              <span className="w-8 text-right pr-2 text-muted-foreground/40 select-none shrink-0">
                {line.type === 'context' ? line.lineNumber : line.type === 'add' ? `+${line.lineNumber}` : `-${line.lineNumber}`}
              </span>
              <span className={`shrink-0 w-4 ${
                line.type === 'add'
                  ? 'text-primary'
                  : line.type === 'remove'
                  ? 'text-red-400'
                  : 'text-muted-foreground/30'
              }`}>
                {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
              </span>
              <span className="flex-1 whitespace-pre-wrap break-all">{line.content}</span>
            </div>
          ))}
          {hasMore && (
            <div className="px-3 py-1 text-xs text-muted-foreground bg-muted/20 text-center border-t border-border">
              ... {lines.length - maxLines} more lines
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
