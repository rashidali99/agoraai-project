/**
 * Chat store — manages messages, streaming state, diff expansion,
 * command approvals, and clarification answers.
 */

import { create } from 'zustand';
import type {
  ChatMessage, ToolCall, TodoItem, ClarificationAnswer, MessageSegment,
} from '@/types';

// ── State ───────────────────────────────────────────────────────────────────

interface ChatState {
  messages: ChatMessage[];
  isStreaming: boolean;
  activeMessageId: string | null;
  expandedDiffs: Set<string>;
  pendingApprovals: Map<string, 'approved' | 'approved-whitelist' | 'denied'>;
}

// ── Actions ─────────────────────────────────────────────────────────────────

interface ChatActions {
  addMessage: (message: ChatMessage) => void;
  updateMessage: (messageId: string, patch: Partial<ChatMessage>) => void;
  setMessages: (messages: ChatMessage[]) => void;
  toggleDiff: (toolCallId: string) => void;
  startStreaming: (messageId: string) => void;
  stopStreaming: () => void;
  addToolCall: (messageId: string, toolCall: ToolCall) => void;
  updateToolCall: (messageId: string, toolCallId: string, patch: Partial<ToolCall>) => void;
  approveCommand: (toolCallId: string, decision: 'approved' | 'approved-whitelist' | 'denied') => void;
  denyCommand: (toolCallId: string) => void;
  submitClarification: (messageId: string, answers: ClarificationAnswer[]) => void;
  compact: () => void;
  forkFromMessage: (messageId: string) => void;
  regenerate: (messageId: string) => void;
  appendText: (messageId: string, delta: string) => void;
  appendThinking: (messageId: string, delta: string) => void;
  startThinking: (messageId: string) => void;
  endThinking: (messageId: string) => void;
  addSegment: (messageId: string, segment: MessageSegment) => void;
  reset: () => void;
}

type ChatStore = ChatState & ChatActions;

const initialState: ChatState = {
  messages: [],
  isStreaming: false,
  activeMessageId: null,
  expandedDiffs: new Set(),
  pendingApprovals: new Map(),
};

export const useChatStore = create<ChatStore>((set, get) => ({
  ...initialState,

  addMessage: (message) =>
    set((s) => ({ messages: [...s.messages, message] })),

  updateMessage: (messageId, patch) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === messageId ? { ...m, ...patch } : m
      ),
    })),

  setMessages: (messages) => set({ messages }),

  toggleDiff: (toolCallId) =>
    set((s) => {
      const next = new Set(s.expandedDiffs);
      if (next.has(toolCallId)) {
        next.delete(toolCallId);
      } else {
        next.add(toolCallId);
      }
      return { expandedDiffs: next };
    }),

  startStreaming: (messageId) =>
    set({ isStreaming: true, activeMessageId: messageId }),

  stopStreaming: () =>
    set((s) => ({
      isStreaming: false,
      messages: s.messages.map((m) =>
        m.isStreaming ? { ...m, isStreaming: false, isThinkingStreaming: false } : m
      ),
    })),

  addToolCall: (messageId, toolCall) =>
    set((s) => ({
      messages: s.messages.map((m) => {
        if (m.id !== messageId) return m;
        const stamped: ToolCall = {
          ...toolCall,
          runningSince: toolCall.status === 'running' ? toolCall.runningSince ?? Date.now() : toolCall.runningSince,
        };
        const nextSegments: MessageSegment[] = [
          ...(m.segments || []),
          { kind: 'tool', toolCallId: stamped.id },
        ];
        return {
          ...m,
          toolCalls: [...(m.toolCalls || []), stamped],
          segments: nextSegments,
        };
      }),
    })),

  updateToolCall: (messageId, toolCallId, patch) =>
    set((s) => ({
      messages: s.messages.map((m) => {
        if (m.id !== messageId) return m;
        return {
          ...m,
          toolCalls: (m.toolCalls || []).map((tc) => {
            if (tc.id !== toolCallId) return tc;
            const merged: ToolCall = { ...tc, ...patch };
            if (patch.status === 'running' && !merged.runningSince) {
              merged.runningSince = Date.now();
            }
            if (
              (patch.status === 'completed' || patch.status === 'failed') &&
              tc.status === 'running'
            ) {
              merged.runningSince = undefined;
            }
            return merged;
          }),
        };
      }),
    })),

  approveCommand: (toolCallId, decision) =>
    set((s) => {
      const next = new Map(s.pendingApprovals);
      next.set(toolCallId, decision);
      return { pendingApprovals: next };
    }),

  denyCommand: (toolCallId) =>
    set((s) => {
      const next = new Map(s.pendingApprovals);
      next.set(toolCallId, 'denied');
      return { pendingApprovals: next };
    }),

  submitClarification: (messageId, answers) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === messageId
          ? { ...m, clarificationAnswers: answers, clarificationSubmitted: true }
          : m
      ),
    })),

  compact: () => {
    const { messages } = get();
    // Keep the last user message and any active assistant message,
    // plus a compaction notice
    if (messages.length <= 2) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    const compacted: ChatMessage[] = [];
    if (lastUser) compacted.push(lastUser);
    if (lastAssistant) compacted.push(lastAssistant);
    set({ messages: compacted });
  },

  forkFromMessage: (messageId) => {
    const { messages } = get();
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return;
    set({ messages: messages.slice(0, idx + 1) });
  },

  regenerate: (messageId) => {
    const { messages } = get();
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return;
    // Remove the message and all that follow; the agent service will re-send
    set({ messages: messages.slice(0, idx) });
  },

  appendText: (messageId, delta) =>
    set((s) => ({
      messages: s.messages.map((m) => {
        if (m.id !== messageId) return m;
        const nextSegments: MessageSegment[] = [...(m.segments || [])];
        const last = nextSegments[nextSegments.length - 1];
        if (last && last.kind === 'text') {
          nextSegments[nextSegments.length - 1] = {
            kind: 'text',
            text: last.text + delta,
          };
        } else {
          nextSegments.push({ kind: 'text', text: delta });
        }
        return {
          ...m,
          content: m.content + delta,
          segments: nextSegments,
          isStreaming: true,
        };
      }),
    })),

  appendThinking: (messageId, delta) =>
    set((s) => ({
      messages: s.messages.map((m) => {
        if (m.id !== messageId) return m;
        const newThinking = (m.thinkingContent ?? '') + delta;
        const newSegments = (m.segments ?? []).map((seg) =>
          seg.kind === 'thinking' && seg.isStreaming
            ? { ...seg, text: (seg.text ?? '') + delta }
            : seg
        );
        return { ...m, thinkingContent: newThinking, segments: newSegments };
      }),
    })),

  startThinking: (messageId) =>
    set((s) => ({
      messages: s.messages.map((m) => {
        if (m.id !== messageId) return m;
        const thinkSeg: MessageSegment = { kind: 'thinking', text: '', isStreaming: true };
        return {
          ...m,
          thinkingContent: '',
          isThinkingStreaming: true,
          segments: [...(m.segments ?? []), thinkSeg],
        };
      }),
    })),

  endThinking: (messageId) =>
    set((s) => ({
      messages: s.messages.map((m) => {
        if (m.id !== messageId) return m;
        const newSegments = (m.segments ?? []).map((seg) =>
          seg.kind === 'thinking' ? { ...seg, isStreaming: false } : seg
        );
        return { ...m, isThinkingStreaming: false, segments: newSegments };
      }),
    })),

  addSegment: (messageId, segment) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === messageId
          ? { ...m, segments: [...(m.segments ?? []), segment] }
          : m
      ),
    })),

  reset: () => set(initialState),
}));
