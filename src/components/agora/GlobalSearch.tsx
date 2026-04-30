'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, MessageSquare, Clock, X, GitBranch, FileText } from 'lucide-react';
import { ChatMessage, Project } from '@/lib/types';

interface GlobalSearchProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  messages: ChatMessage[];
  onSelectSession: (sessionId: string) => void;
}

type ResultItem =
  | { type: 'session'; id: string; label: string; sub: string; sessionId: string }
  | { type: 'message'; id: string; label: string; sub: string; role: 'user' | 'assistant' };

export function GlobalSearch({ isOpen, onClose, projects, messages, onSelectSession }: GlobalSearchProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const results = useMemo<ResultItem[]>(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    const found: ResultItem[] = [];

    // Search sessions by name
    projects.forEach((p) => {
      p.sessions.forEach((s) => {
        if (s.name.toLowerCase().includes(q)) {
          found.push({
            type: 'session',
            id: `sess-${s.id}`,
            label: s.name,
            sub: `${p.name} · ${s.timestamp}`,
            sessionId: s.id,
          });
        }
      });
    });

    // Search current session messages
    messages.forEach((m) => {
      const text = m.content || '';
      if (text.toLowerCase().includes(q)) {
        const snippet = (() => {
          const idx = text.toLowerCase().indexOf(q);
          const start = Math.max(0, idx - 30);
          const end = Math.min(text.length, idx + 60);
          return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
        })();
        found.push({
          type: 'message',
          id: m.id,
          label: snippet,
          sub: m.role === 'user' ? 'You · current session' : 'AgoraAI · current session',
          role: m.role,
        });
      }
    });

    return found.slice(0, 24);
  }, [query, messages, projects]);

  useEffect(() => { setSelectedIndex(0); }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIndex((i) => Math.min(i + 1, results.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIndex((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter' && results[selectedIndex]) {
      const r = results[selectedIndex];
      if (r.type === 'session') { onSelectSession(r.sessionId); onClose(); }
      else onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-[12%] left-1/2 -translate-x-1/2 w-full max-w-[600px] z-[101] px-4"
          >
            <div className="bg-popover rounded-2xl border border-border shadow-2xl overflow-hidden">
              {/* Search input */}
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
                <Search className="w-4 h-4 text-muted-foreground shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Search sessions, messages, and files…"
                  className="flex-1 bg-transparent text-sm placeholder:text-muted-foreground/50 focus:outline-none"
                />
                {query && (
                  <button
                    onClick={() => setQuery('')}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                    aria-label="Clear"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <kbd className="text-[10px] text-muted-foreground bg-muted/60 border border-border px-1.5 py-0.5 rounded-md font-mono shrink-0">
                  esc
                </kbd>
              </div>

              {/* Results body */}
              <div className="max-h-[420px] overflow-y-auto agora-scroll">
                {query.trim() === '' ? (
                  <div className="px-4 py-8 text-center">
                    <Search className="w-8 h-8 text-muted-foreground/25 mx-auto mb-2.5" />
                    <p className="text-sm text-muted-foreground">Type to search across all sessions and messages</p>
                    <div className="flex items-center justify-center gap-4 mt-3 text-[10px] text-muted-foreground/60">
                      <span><kbd className="font-mono bg-muted/60 border border-border px-1 rounded">⌘P</kbd> or <kbd className="font-mono bg-muted/60 border border-border px-1 rounded">⌘F</kbd> to open</span>
                    </div>
                  </div>
                ) : results.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-sm text-muted-foreground">No results for &ldquo;{query}&rdquo;</p>
                    <p className="text-xs text-muted-foreground/60 mt-1">Try different keywords</p>
                  </div>
                ) : (
                  <div className="py-1.5">
                    {/* Group sessions first */}
                    {results.filter((r) => r.type === 'session').length > 0 && (
                      <div>
                        <div className="px-3 pt-2.5 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground/60 font-semibold">
                          Sessions
                        </div>
                        {results.filter((r) => r.type === 'session').map((r, i) => {
                          const globalIdx = results.indexOf(r);
                          return (
                            <button
                              key={r.id}
                              className={`w-full flex items-start gap-3 px-4 py-2.5 transition-colors text-left ${
                                globalIdx === selectedIndex ? 'bg-accent' : 'hover:bg-accent/40'
                              }`}
                              onClick={() => {
                                if (r.type === 'session') onSelectSession(r.sessionId);
                                onClose();
                              }}
                              onMouseEnter={() => setSelectedIndex(globalIdx)}
                            >
                              <GitBranch className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <div className="text-sm text-foreground font-medium truncate">{r.label}</div>
                                <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                                  <Clock className="w-2.5 h-2.5" />
                                  {r.sub}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Messages */}
                    {results.filter((r) => r.type === 'message').length > 0 && (
                      <div>
                        <div className="px-3 pt-2.5 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground/60 font-semibold">
                          Messages
                        </div>
                        {results.filter((r) => r.type === 'message').map((r) => {
                          const globalIdx = results.indexOf(r);
                          return (
                            <button
                              key={r.id}
                              className={`w-full flex items-start gap-3 px-4 py-2.5 transition-colors text-left ${
                                globalIdx === selectedIndex ? 'bg-accent' : 'hover:bg-accent/40'
                              }`}
                              onClick={onClose}
                              onMouseEnter={() => setSelectedIndex(globalIdx)}
                            >
                              <MessageSquare
                                className={`w-4 h-4 shrink-0 mt-0.5 ${
                                  r.type === 'message' && r.role === 'user' ? 'text-blue-400' : 'text-purple-400'
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="text-sm text-foreground truncate">{r.label}</div>
                                <div className="text-xs text-muted-foreground mt-0.5">{r.sub}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-4 py-2 border-t border-border flex items-center gap-3 text-[10px] text-muted-foreground/60">
                <span><kbd className="font-mono">↑↓</kbd> navigate</span>
                <span><kbd className="font-mono">↵</kbd> go to session</span>
                <div className="flex-1" />
                <span>{results.length > 0 ? `${results.length} result${results.length !== 1 ? 's' : ''}` : ''}</span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
