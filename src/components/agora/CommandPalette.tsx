'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Settings, MessageCircle, FileText, Hash,
  Keyboard, PanelRightOpen, Zap,
} from 'lucide-react';
import { Mode } from '@/lib/types';

interface PaletteItem {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  action: () => void;
  shortcut?: string;
  group: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings: (section?: string) => void;
  onNewSession: () => void;
  onToggleChangelog: () => void;
  onChangeMode: (mode: Mode) => void;
  onOpenSearch: () => void;
  onShowShortcuts: () => void;
}

export function CommandPalette({
  isOpen, onClose, onOpenSettings, onNewSession,
  onToggleChangelog, onChangeMode, onOpenSearch, onShowShortcuts,
}: CommandPaletteProps) {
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

  const items = useMemo<PaletteItem[]>(() => [
    {
      id: 'new-session', label: 'New Session',
      description: 'Start a fresh chat in the current project',
      icon: <MessageCircle className="w-4 h-4" />,
      action: () => { onNewSession(); onClose(); },
      group: 'Sessions', shortcut: '⌘N',
    },
    {
      id: 'settings', label: 'Open Settings',
      description: 'Configure providers, models, agents and more',
      icon: <Settings className="w-4 h-4" />,
      action: () => { onOpenSettings(); onClose(); },
      group: 'Navigation', shortcut: '⌘,',
    },
    {
      id: 'settings-models', label: 'Settings → Models',
      description: 'Switch AI provider or configure API keys',
      icon: <Settings className="w-4 h-4" />,
      action: () => { onOpenSettings('models'); onClose(); },
      group: 'Navigation',
    },
    {
      id: 'settings-indexing', label: 'Settings → Indexing',
      description: 'Manage codebase index settings',
      icon: <Settings className="w-4 h-4" />,
      action: () => { onOpenSettings('indexing'); onClose(); },
      group: 'Navigation',
    },
    {
      id: 'settings-skills', label: 'Settings → Skills',
      description: 'Browse and manage agent skills',
      icon: <Zap className="w-4 h-4" />,
      action: () => { onOpenSettings('skills'); onClose(); },
      group: 'Navigation',
    },
    {
      id: 'shortcuts', label: 'Keyboard Shortcuts',
      description: 'View all keyboard shortcuts',
      icon: <Keyboard className="w-4 h-4" />,
      action: () => { onShowShortcuts(); onClose(); },
      group: 'Navigation', shortcut: '⌘/',
    },
    {
      id: 'search', label: 'Search Sessions',
      description: 'Find past conversations, files, and decisions',
      icon: <Search className="w-4 h-4" />,
      action: () => { onOpenSearch(); onClose(); },
      group: 'Search', shortcut: '⌘P',
    },
    {
      id: 'changelog', label: 'Toggle Changelog Panel',
      description: 'Show or hide pending file changes',
      icon: <PanelRightOpen className="w-4 h-4" />,
      action: () => { onToggleChangelog(); onClose(); },
      group: 'Panels',
    },
    {
      id: 'mode-plan', label: 'Mode: Plan',
      description: 'AI plans before writing code — best for large tasks',
      icon: <Hash className="w-4 h-4 text-amber-400" />,
      action: () => { onChangeMode('plan'); onClose(); },
      group: 'Mode',
    },
    {
      id: 'mode-build', label: 'Mode: Build',
      description: 'AI writes code directly — fast iteration',
      icon: <Hash className="w-4 h-4 text-primary" />,
      action: () => { onChangeMode('build'); onClose(); },
      group: 'Mode',
    },
    {
      id: 'mode-explain', label: 'Mode: Explain',
      description: 'AI narrates what your code does — read-only',
      icon: <Hash className="w-4 h-4 text-sky-400" />,
      action: () => { onChangeMode('explain'); onClose(); },
      group: 'Mode',
    },
    {
      id: 'mode-review', label: 'Mode: Review',
      description: 'AI reviews code quality and suggests improvements',
      icon: <Hash className="w-4 h-4 text-purple-400" />,
      action: () => { onChangeMode('review'); onClose(); },
      group: 'Mode',
    },
    {
      id: 'mode-debug', label: 'Mode: Debug',
      description: 'AI traces errors, runs tests, and finds root causes',
      icon: <Hash className="w-4 h-4 text-red-400" />,
      action: () => { onChangeMode('debug'); onClose(); },
      group: 'Mode',
    },
    {
      id: 'docs', label: 'Open Plan Tab',
      description: 'View the current implementation plan',
      icon: <FileText className="w-4 h-4" />,
      action: () => { onClose(); },
      group: 'Panels',
    },
  ], [onClose, onNewSession, onOpenSettings, onToggleChangelog, onChangeMode, onOpenSearch, onShowShortcuts]);

  const filtered = useMemo(() => {
    if (!query.trim()) return items;
    const q = query.toLowerCase();
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.description?.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q)
    );
  }, [query, items]);

  const grouped = useMemo(() => {
    const g: Record<string, PaletteItem[]> = {};
    filtered.forEach((item) => {
      if (!g[item.group]) g[item.group] = [];
      g[item.group].push(item);
    });
    return g;
  }, [filtered]);

  useEffect(() => { setSelectedIndex(0); }, [query]);

  // Build a flat index map for keyboard navigation
  const flatItems = useMemo(() => filtered, [filtered]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, flatItems.length - 1));
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    }
    if (e.key === 'Enter') {
      flatItems[selectedIndex]?.action();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100]"
          />

          {/* Palette panel */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-[14%] left-1/2 -translate-x-1/2 w-full max-w-[560px] z-[101] px-4"
          >
            <div className="bg-popover rounded-2xl border border-border shadow-2xl overflow-hidden">
              {/* Search bar */}
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
                <Search className="w-4 h-4 text-muted-foreground shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a command or search…"
                  className="flex-1 bg-transparent text-sm placeholder:text-muted-foreground/50 focus:outline-none"
                />
                <kbd className="text-[10px] text-muted-foreground bg-muted/60 border border-border px-1.5 py-0.5 rounded-md font-mono shrink-0">
                  esc
                </kbd>
              </div>

              {/* Results */}
              <div className="max-h-[360px] overflow-y-auto agora-scroll py-1.5">
                {Object.entries(grouped).length === 0 ? (
                  <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                    No commands match &ldquo;{query}&rdquo;
                  </div>
                ) : (
                  (() => {
                    let flatIdx = 0;
                    return Object.entries(grouped).map(([group, groupItems]) => (
                      <div key={group}>
                        <div className="px-3 pt-2.5 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground/60 font-semibold">
                          {group}
                        </div>
                        {groupItems.map((item) => {
                          const idx = flatIdx++;
                          const isActive = idx === selectedIndex;
                          return (
                            <button
                              key={item.id}
                              className={`w-full flex items-center gap-3 px-3 py-2 text-sm transition-colors ${
                                isActive
                                  ? 'bg-accent text-foreground'
                                  : 'text-muted-foreground hover:bg-accent/40'
                              }`}
                              onClick={item.action}
                              onMouseEnter={() => setSelectedIndex(idx)}
                            >
                              <span className={`shrink-0 ${isActive ? 'text-foreground' : 'text-muted-foreground'}`}>
                                {item.icon}
                              </span>
                              <span className="flex-1 text-left">
                                <span className="text-foreground font-medium">{item.label}</span>
                                {item.description && (
                                  <span className="text-muted-foreground text-xs ml-2 font-normal">
                                    {item.description}
                                  </span>
                                )}
                              </span>
                              {item.shortcut && (
                                <kbd className="text-[10px] text-muted-foreground/60 bg-muted/60 border border-border px-1.5 py-0.5 rounded-md font-mono shrink-0">
                                  {item.shortcut}
                                </kbd>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ));
                  })()
                )}
              </div>

              {/* Footer hint */}
              <div className="px-4 py-2 border-t border-border flex items-center gap-3 text-[10px] text-muted-foreground/60">
                <span><kbd className="font-mono">↑↓</kbd> navigate</span>
                <span><kbd className="font-mono">↵</kbd> select</span>
                <span><kbd className="font-mono">esc</kbd> close</span>
                <div className="flex-1" />
                <span>⌘K to open</span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
