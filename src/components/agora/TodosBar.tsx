'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Circle, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { TodoItem } from '@/lib/types';

interface TodosBarProps {
  todos: TodoItem[];
  onUpdateTodo?: (id: string, status: TodoItem['status']) => void;
}

export function TodosBar({ todos, onUpdateTodo }: TodosBarProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  // Track the todos "identity" (ids joined) so we only auto-collapse when the
  // completion state first flips after a plan change — not every render.
  const lastIdentityRef = useRef<string>('');

  const completed = todos.filter((t) => t.status === 'completed');
  const allDone = todos.length > 0 && completed.length === todos.length;

  // When a new set of todos arrives (different ids), reset the expanded flag.
  // Then, if every todo is already completed, collapse by default so we don't
  // duplicate the inline "All todos completed" snapshot card in the chat.
  useEffect(() => {
    const identity = todos.map((t) => t.id).join('|');
    if (identity !== lastIdentityRef.current) {
      lastIdentityRef.current = identity;
      setIsExpanded(!allDone);
    } else if (allDone && isExpanded) {
      // Todos identity is stable but we just transitioned to all-done.
      // Only collapse automatically once — user can still expand manually.
      setIsExpanded(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todos]);

  if (todos.length === 0) return null;

  const current = todos.find(t => t.status === 'current');
  const pending = todos.filter(t => t.status === 'pending');
  const progress = (completed.length / todos.length) * 100;

  return (
    <div className="px-4 pt-2 pb-1 bg-background">
      <div className="max-w-3xl mx-auto rounded-2xl border border-border bg-card/60 backdrop-blur-sm overflow-hidden">
      <button
        className="w-full flex items-center gap-3 px-3 py-2 hover:bg-accent/30 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        {/* Progress ring */}
        <div className="relative w-5 h-5 shrink-0">
          <svg className="w-5 h-5 -rotate-90" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted/50" />
            <circle
              cx="10" cy="10" r="8" fill="none"
              stroke="currentColor" strokeWidth="2"
              strokeDasharray={`${(progress / 100) * 50.27} 50.27`}
              strokeLinecap="round"
              className="text-primary transition-all duration-500"
            />
          </svg>
        </div>

        {/* Current task */}
        {current ? (
          <div className="flex-1 min-w-0 text-left">
            <span className="text-sm text-muted-foreground mr-1.5">Current:</span>
            <span className="text-sm font-medium text-foreground truncate">{current.text}</span>
          </div>
        ) : (
          <div className="flex-1 text-left">
            <span className="text-sm text-primary">
              {completed.length === todos.length ? 'All tasks completed' : `${completed.length}/${todos.length} tasks done`}
            </span>
          </div>
        )}

        {/* Counts */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground">
            {completed.length}✓ {pending.length}○
          </span>
          {isExpanded ? (
            <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
          )}
        </div>
      </button>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden border-t border-border/60"
          >
            <div className="py-1.5 space-y-0 max-h-40 overflow-y-auto agora-scroll">
              {todos.map((todo) => (
                <button
                  key={todo.id}
                  className="w-full flex items-center gap-2 px-3 py-1 text-sm hover:bg-accent/30 transition-colors"
                  onClick={() => onUpdateTodo?.(todo.id, todo.status === 'completed' ? 'pending' : 'completed')}
                >
                  {todo.status === 'completed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                  ) : todo.status === 'current' ? (
                    <Loader2 className="w-3.5 h-3.5 text-amber-400 shrink-0 animate-spin" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />
                  )}
                  <span className={`${
                    todo.status === 'completed'
                      ? 'line-through text-muted-foreground'
                      : todo.status === 'current'
                      ? 'text-foreground font-medium'
                      : 'text-muted-foreground'
                  }`}>
                    {todo.text}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
}
