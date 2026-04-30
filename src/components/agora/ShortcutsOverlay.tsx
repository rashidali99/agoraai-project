'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Keyboard, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { SHORTCUT_GROUPS, keyLabel, searchShortcuts } from '@/lib/shortcuts';

interface ShortcutsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ShortcutsOverlay({ isOpen, onClose }: ShortcutsOverlayProps) {
  const [query, setQuery] = useState('');
  const groups = query ? searchShortcuts(query) : SHORTCUT_GROUPS.map((g) => ({ group: g, matches: g.shortcuts }));
  const total = groups.reduce((s, g) => s + g.matches.length, 0);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 4 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[80vh] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-border flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-semibold flex-1">Keyboard Shortcuts</h2>
              <Button
                variant="ghost"
                size="icon"
                className="w-7 h-7 rounded-md"
                onClick={onClose}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="px-5 pt-3 pb-2 border-b border-border/60 bg-background/40">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search shortcuts..."
                  className="h-8 text-xs bg-background/60 pl-8"
                />
              </div>
              <div className="text-xs text-muted-foreground mt-1.5">
                {total} shortcut{total === 1 ? '' : 's'}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto agora-scroll px-5 py-4 space-y-5">
              {groups.map(({ group, matches }) => (
                <div key={group.id}>
                  <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                    {group.label}
                  </div>
                  <div className="rounded-lg border border-border bg-background/40 divide-y divide-border">
                    {matches.map((sc) => (
                      <div key={sc.id} className="flex items-center gap-3 px-3 py-2">
                        <div className="flex-1 min-w-0 text-[12px]">{sc.label}</div>
                        <div className="flex items-center gap-1">
                          {sc.keys.map((k, i) => (
                            <React.Fragment key={`${sc.id}-${i}`}>
                              <kbd className="px-1.5 py-0.5 rounded-md border border-border bg-muted/60 text-[11px] font-mono min-w-[1.5rem] text-center">
                                {keyLabel(k)}
                              </kbd>
                              {i < sc.keys.length - 1 && (
                                <span className="text-xs text-muted-foreground">+</span>
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {groups.length === 0 && (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  No shortcuts matched &ldquo;{query}&rdquo;.
                </div>
              )}
            </div>

            <div className="px-5 py-2.5 border-t border-border bg-background/40 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                Press{' '}
                <kbd className="px-1 py-0.5 rounded-md border border-border bg-muted/60 text-[11px] font-mono">
                  Esc
                </kbd>{' '}
                to close
              </span>
              <span className="text-xs text-muted-foreground">
                Manage in Settings &rarr; Keyboard Shortcuts
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
