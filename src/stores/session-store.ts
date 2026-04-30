/**
 * Session store — manages projects, sessions, and workspace state.
 */

import { create } from 'zustand';
import type { Project, Session, WorkspaceFile, Mode } from '@/types';

// ── State ───────────────────────────────────────────────────────────────────

interface SessionState {
  projects: Project[];
  activeSessionId: string | null;
  sessions: Session[];
  workspace: string | null;
  workspaceTree: WorkspaceFile[];
  mode: Mode;
  contextUsed: number;
  contextLimit: number;
}

// ── Actions ─────────────────────────────────────────────────────────────────

interface SessionActions {
  loadSessions: () => Promise<void>;
  createSession: (opts?: { mode?: Mode; name?: string }) => Promise<string>;
  selectSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  renameSession: (id: string, name: string) => void;
  setWorkspace: (path: string) => Promise<void>;
  loadWorkspaceTree: () => Promise<void>;
  setMode: (mode: Mode) => void;
  setContextUsed: (used: number) => void;
  addSession: (session: Session) => void;
  setActiveSession: (id: string | null) => void;
  reset: () => void;
}

type SessionStore = SessionState & SessionActions;

const initialState: SessionState = {
  projects: [],
  activeSessionId: null,
  sessions: [],
  workspace: null,
  workspaceTree: [],
  mode: (typeof localStorage !== 'undefined'
    ? localStorage.getItem('agora_mode') as Mode
    : null) || 'build',
  contextUsed: 0,
  contextLimit: 200000,
};

export const useSessionStore = create<SessionStore>((set, get) => ({
  ...initialState,

  loadSessions: async () => {
    // Will be implemented via agent-service in real app
    // For now, load from mock data or Tauri backend
  },

  createSession: async (opts) => {
    const mode = opts?.mode ?? get().mode;
    const name = opts?.name ?? 'New chat';
    const session: Session = {
      id: `sess-${Date.now()}`,
      name,
      timestamp: new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }),
      isActive: true,
      messages: [],
      mode,
      todos: [],
      contextUsed: 0,
      contextLimit: get().contextLimit,
    };
    set((s) => ({
      sessions: [session, ...s.sessions],
      activeSessionId: session.id,
      mode,
    }));
    localStorage.setItem('agora_mode', mode);
    return session.id;
  },

  selectSession: async (id) => {
    set((s) => ({
      activeSessionId: id,
      sessions: s.sessions.map((sess) => ({
        ...sess,
        isActive: sess.id === id,
      })),
    }));
  },

  deleteSession: async (id) => {
    set((s) => ({
      sessions: s.sessions.filter((sess) => sess.id !== id),
      activeSessionId: s.activeSessionId === id ? null : s.activeSessionId,
    }));
  },

  renameSession: (id, name) => {
    set((s) => ({
      sessions: s.sessions.map((sess) =>
        sess.id === id ? { ...sess, name } : sess
      ),
    }));
  },

  setWorkspace: async (path) => {
    set({
      workspace: path,
      workspaceTree: [],
      sessions: [],
      activeSessionId: null,
    });
  },

  loadWorkspaceTree: async () => {
    // Will delegate to fs-service
  },

  setMode: (mode) => {
    localStorage.setItem('agora_mode', mode);
    set({ mode });
  },

  setContextUsed: (used) => set({ contextUsed: used }),

  addSession: (session) =>
    set((s) => ({
      sessions: [session, ...s.sessions],
      activeSessionId: session.id,
    })),

  setActiveSession: (id) => set({ activeSessionId: id }),

  reset: () => set(initialState),
}));
