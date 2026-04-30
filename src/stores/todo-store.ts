/**
 * Todo store — manages todo items that track plan execution progress.
 */

import { create } from 'zustand';
import type { TodoItem } from '@/types';

// ── State ───────────────────────────────────────────────────────────────────

interface TodoState {
  todos: TodoItem[];
}

// ── Actions ─────────────────────────────────────────────────────────────────

interface TodoActions {
  addTodo: (todo: TodoItem) => void;
  updateTodo: (id: string, patch: Partial<TodoItem>) => void;
  setTodos: (todos: TodoItem[]) => void;
  removeTodo: (id: string) => void;
  clearCompleted: () => void;
  reset: () => void;
}

type TodoStore = TodoState & TodoActions;

const initialState: TodoState = {
  todos: [],
};

export const useTodoStore = create<TodoStore>((set) => ({
  ...initialState,

  addTodo: (todo) =>
    set((s) => ({ todos: [...s.todos, todo] })),

  updateTodo: (id, patch) =>
    set((s) => ({
      todos: s.todos.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    })),

  setTodos: (todos) => set({ todos }),

  removeTodo: (id) =>
    set((s) => ({ todos: s.todos.filter((t) => t.id !== id) })),

  clearCompleted: () =>
    set((s) => ({ todos: s.todos.filter((t) => t.status !== 'completed') })),

  reset: () => set(initialState),
}));
