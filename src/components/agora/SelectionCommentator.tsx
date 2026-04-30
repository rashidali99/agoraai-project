'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SelectionComment } from '@/lib/types';

interface SelectionCommentatorProps {
  children: React.ReactNode;
  comments: SelectionComment[];
  onAddComment: (comment: SelectionComment) => void;
  onRemoveComment?: (id: string) => void;
  onJumpToComment?: (id: string) => void;
}

// Simple hash for anchoring
function hashString(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h).toString(36);
}

interface Popover {
  rect: DOMRect;
  selectedText: string;
  contextBefore: string;
  contextAfter: string;
}

export function SelectionCommentator({
  children, comments, onAddComment,
}: SelectionCommentatorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [popover, setPopover] = useState<Popover | null>(null);
  const [commentText, setCommentText] = useState('');
  const commentInputRef = useRef<HTMLTextAreaElement>(null);

  // Capture selection on mouseup within the host
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const onMouseUp = () => {
      // Defer a tick so Safari/Firefox update the selection
      setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
          return;
        }
        const range = sel.getRangeAt(0);

        // Ensure selection is inside host
        const container = range.commonAncestorContainer;
        if (!host.contains(container.nodeType === 1 ? (container as Element) : container.parentElement)) {
          return;
        }

        const selectedText = sel.toString().trim();
        if (selectedText.length < 3) return;

        // Grab context for anchoring
        const fullText = host.innerText || '';
        const idx = fullText.indexOf(selectedText);
        const contextBefore = idx > 0 ? fullText.slice(Math.max(0, idx - 24), idx) : '';
        const contextAfter = idx >= 0
          ? fullText.slice(idx + selectedText.length, Math.min(fullText.length, idx + selectedText.length + 24))
          : '';

        const rect = range.getBoundingClientRect();

        setPopover({
          rect,
          selectedText,
          contextBefore,
          contextAfter,
        });
      }, 10);
    };

    host.addEventListener('mouseup', onMouseUp);
    return () => host.removeEventListener('mouseup', onMouseUp);
  }, []);

  // Dismiss popover on outside click
  useEffect(() => {
    if (!popover) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const pop = document.getElementById('selection-popover');
      if (pop && pop.contains(target)) return;
      if (hostRef.current?.contains(target)) {
        // if clicking inside host on empty space, dismiss
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) {
          setPopover(null);
          setCommentText('');
        }
      } else {
        setPopover(null);
        setCommentText('');
      }
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [popover]);

  const submit = useCallback(() => {
    if (!popover || !commentText.trim()) return;
    const anchorHash = hashString(popover.contextBefore + '|' + popover.selectedText + '|' + popover.contextAfter);
    const comment: SelectionComment = {
      id: `sc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      text: commentText.trim(),
      selectedText: popover.selectedText,
      anchorHash,
      timestamp: new Date().toISOString(),
      status: 'pending',
    };
    onAddComment(comment);
    setPopover(null);
    setCommentText('');
    window.getSelection()?.removeAllRanges();
  }, [popover, commentText, onAddComment]);

  // Highlight anchored text
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // Remove existing highlights
    host.querySelectorAll('mark[data-agora-anchor]').forEach((m) => {
      const parent = m.parentNode;
      if (parent) {
        while (m.firstChild) parent.insertBefore(m.firstChild, m);
        parent.removeChild(m);
        parent.normalize();
      }
    });

    if (comments.length === 0) return;

    comments.forEach((c) => {
      if (!c.selectedText || !c.id) return;
      highlightText(host, c.selectedText, c.id, c.status || 'pending');
    });
  }, [comments]);

  return (
    <div ref={hostRef} className="relative">
      {children}

      <AnimatePresence>
        {popover && (
          <motion.div
            id="selection-popover"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.96 }}
            transition={{ duration: 0.12 }}
            className="fixed z-50 bg-popover border border-border rounded-xl shadow-2xl p-3 w-[320px]"
            style={{
              top: Math.min(popover.rect.bottom + window.scrollY + 8, window.innerHeight - 200),
              left: Math.min(popover.rect.left + window.scrollX, window.innerWidth - 340),
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 mb-2">
              <MessageSquare className="w-3.5 h-3.5 text-primary" />
              <span className="text-xs font-medium text-foreground">Add inline comment</span>
              <div className="flex-1" />
              <button
                className="w-5 h-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent"
                onClick={() => {
                  setPopover(null);
                  setCommentText('');
                }}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="mb-2 text-xs text-primary/80 font-mono bg-primary/5 border border-primary/10 rounded-md px-2 py-1 max-h-14 overflow-y-auto agora-scroll">
              &quot;{popover.selectedText.length > 120 ? popover.selectedText.slice(0, 120) + '…' : popover.selectedText}&quot;
            </div>
            <textarea
              ref={commentInputRef}
              autoFocus
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  submit();
                }
                if (e.key === 'Escape') {
                  setPopover(null);
                  setCommentText('');
                }
              }}
              placeholder="Suggest a change, ask for clarification..."
              className="w-full min-h-[60px] px-2.5 py-2 text-xs bg-background/50 border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-ring/30 focus:border-ring/30 resize-none"
            />
            <div className="flex items-center gap-2 mt-2">
              <span className="text-xs text-muted-foreground">
                <kbd className="px-1 py-0.5 rounded bg-muted/60 font-mono text-[9px]">⌘</kbd>+
                <kbd className="px-1 py-0.5 rounded bg-muted/60 font-mono text-[9px]">Enter</kbd> to send
              </span>
              <div className="flex-1" />
              <Button
                size="sm"
                className="h-7 text-xs rounded-md gap-1 bg-primary hover:bg-primary/90 text-primary-foreground"
                disabled={!commentText.trim()}
                onClick={submit}
              >
                <Send className="w-3 h-3" /> Comment
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Walk text nodes and wrap the first occurrence of `needle` in a <mark>.
function highlightText(host: HTMLElement, needle: string, id: string, status: 'pending' | 'resolved'): void {
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
      // Skip nodes inside existing marks
      let parent = node.parentElement;
      while (parent && parent !== host) {
        if (parent.tagName === 'MARK' && parent.hasAttribute('data-agora-anchor')) {
          return NodeFilter.FILTER_REJECT;
        }
        parent = parent.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let currentNode: Node | null = walker.nextNode();
  while (currentNode) {
    const text = currentNode.nodeValue || '';
    const idx = text.indexOf(needle);
    if (idx >= 0) {
      const range = document.createRange();
      range.setStart(currentNode, idx);
      range.setEnd(currentNode, idx + needle.length);
      const mark = document.createElement('mark');
      mark.setAttribute('data-agora-anchor', id);
      mark.style.backgroundColor =
        status === 'resolved' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.2)';
      mark.style.color = status === 'resolved' ? 'rgb(110, 231, 183)' : 'rgb(252, 211, 77)';
      mark.style.padding = '0 2px';
      mark.style.borderRadius = '3px';
      mark.style.borderBottom =
        status === 'resolved' ? '1px solid rgba(16, 185, 129, 0.4)' : '1px dashed rgba(245, 158, 11, 0.6)';
      try {
        range.surroundContents(mark);
      } catch {
        // Range crosses element boundaries; skip.
      }
      return;
    }
    currentNode = walker.nextNode();
  }
}
