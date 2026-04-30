'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Zap } from 'lucide-react';
import { TodoItem } from '@/lib/types';

interface AgentStatusBarProps {
  todos: TodoItem[];
  isStreaming: boolean;
  onStop: () => void;
}

export function AgentStatusBar({ todos, isStreaming, onStop }: AgentStatusBarProps) {
  const currentTodo = todos.find((t) => t.status === 'current');
  const completedCount = todos.filter((t) => t.status === 'completed').length;
  const totalCount = todos.length;
  const stepNumber = completedCount + (currentTodo ? 1 : 0);

  const isVisible = isStreaming;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.18 }}
          className="overflow-hidden bg-background"
        >
          <div className="px-4 pb-1.5 pt-0">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-primary/8 border border-primary/15">
              {/* Pulsing activity dot */}
              <div className="relative shrink-0 flex items-center justify-center w-4 h-4">
                <span className="absolute w-2 h-2 rounded-full bg-primary opacity-60 animate-ping" />
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              </div>

              {/* Status text */}
              <div className="flex-1 min-w-0 flex items-center gap-1.5 text-xs">
                <span className="text-primary font-medium">Running</span>

                {totalCount > 0 && (
                  <span className="text-muted-foreground font-mono">
                    step {stepNumber}/{totalCount}
                  </span>
                )}

                {currentTodo && (
                  <>
                    <span className="text-border/80">—</span>
                    <span className="text-foreground/80 truncate max-w-[360px]">{currentTodo.text}</span>
                  </>
                )}

                {!currentTodo && !totalCount && (
                  <span className="text-muted-foreground">preparing…</span>
                )}
              </div>

              {/* Separator */}
              <span className="text-border/80 text-xs">|</span>

              {/* Agent badge */}
              <div className="flex items-center gap-1 shrink-0">
                <Zap className="w-3 h-3 text-primary/70" />
                <span className="text-[10px] text-muted-foreground">AgoraAI</span>
              </div>

              {/* Cancel button */}
              <button
                onClick={onStop}
                className="shrink-0 flex items-center gap-1 px-2 h-6 rounded-lg text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors border border-transparent hover:border-destructive/20"
              >
                <X className="w-3 h-3" />
                Cancel
              </button>
            </div>
          </div>
        </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
