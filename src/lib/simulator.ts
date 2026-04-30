/**
 * Simulator engine — drives the whole app from pre-authored scenarios.
 *
 * Scenarios are async generators that yield SimEvent values. The engine
 * dispatches events into React state via a SimContext (callbacks provided
 * by the host component).
 *
 * This is intentionally a pure event-driven model: the host component owns
 * state; the simulator just pushes events and waits between them to create
 * the illusion of a live agent.
 */

import {
  ChatMessage, ToolCall, TodoItem, PlanStep, ChangelogEntry,
  PlanReference, BuildSummaryReference, ClarificationQuestion, Plan,
  MessageSegment, SubAgent,
} from './types';

// ── Event Types ──
export type SimEvent =
  | { kind: 'wait'; ms: number }
  | { kind: 'start_message'; message: ChatMessage }
  | { kind: 'append_text'; messageId: string; delta: string }
  | { kind: 'end_message'; messageId: string }
  | { kind: 'patch_message'; messageId: string; patch: Partial<ChatMessage> }
  | { kind: 'add_tool_call'; messageId: string; toolCall: ToolCall }
  | { kind: 'update_tool_call'; messageId: string; toolCallId: string; patch: Partial<ToolCall> }
  | { kind: 'add_todo'; todo: TodoItem }
  | { kind: 'update_todo'; todoId: string; patch: Partial<TodoItem> }
  | { kind: 'set_todos'; todos: TodoItem[] }
  | { kind: 'add_changelog_entry'; entry: ChangelogEntry }
  | { kind: 'set_changelog'; entries: ChangelogEntry[] }
  | { kind: 'update_changelog_entry'; entryId: string; patch: Partial<ChangelogEntry> }
  | { kind: 'open_plan'; plan: Plan; planRef: PlanReference }
  | { kind: 'update_plan_markdown'; markdown: string }
  | { kind: 'patch_plan_step'; stepId: string; patch: Partial<PlanStep> }
  | { kind: 'set_plan_steps'; steps: PlanStep[] }
  | { kind: 'set_context'; used: number }
  | { kind: 'open_build_summary'; buildRef: BuildSummaryReference }
  | { kind: 'clarify'; messageId: string; questions: ClarificationQuestion[] }
  | { kind: 'set_mode'; mode: 'plan' | 'build' }
  | { kind: 'add_todo_snapshot_message'; messageId: string; todos: TodoItem[]; title: string }
  | { kind: 'start_thinking'; messageId: string }
  | { kind: 'append_thinking'; messageId: string; delta: string }
  | { kind: 'end_thinking'; messageId: string }
  | { kind: 'await_approval'; toolCallId: string }
  | { kind: 'toast'; title: string; description?: string; variant?: 'default' | 'destructive' }
  // ── Multi-agent events ──
  | { kind: 'spawn_agent'; messageId: string; agent: SubAgent }
  | { kind: 'agent_tool_call'; messageId: string; agentId: string; toolCall: ToolCall }
  | { kind: 'agent_tool_update'; messageId: string; agentId: string; toolCallId: string; patch: Partial<ToolCall> }
  | { kind: 'agent_complete'; messageId: string; agentId: string; output: string };

// ── Approval Decision ──
export type ApprovalDecision = 'approved' | 'approved-whitelist' | 'denied';

// ── Host Context ──
export interface SimContext {
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  setTodos: React.Dispatch<React.SetStateAction<TodoItem[]>>;
  setPlan: React.Dispatch<React.SetStateAction<Plan | null>>;
  setPlanSteps: React.Dispatch<React.SetStateAction<PlanStep[]>>;
  setChangelogEntries: React.Dispatch<React.SetStateAction<ChangelogEntry[]>>;
  setContextUsed: React.Dispatch<React.SetStateAction<number>>;
  setMode: React.Dispatch<React.SetStateAction<'plan' | 'build'>>;
  openPlanTab: (planRef: PlanReference) => void;
  openBuildSummaryTab: (buildRef: BuildSummaryReference) => void;
  toast: (t: { title: string; description?: string; variant?: 'default' | 'destructive' }) => void;
  /** Shared bag of pending command approvals, keyed by toolCallId. Scenarios poll this. */
  pendingApprovals?: Record<string, ApprovalDecision>;
  /** Engine writes the last received decision here so scenarios can branch on it. */
  lastApproval?: Record<string, ApprovalDecision>;
}

// ── Helpers ──
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function nowStamp(): string {
  return new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

// Split text into chunks suitable for streaming simulation.
export function streamChunks(text: string, chunkSize: [number, number] = [2, 5]): string[] {
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    const size = Math.floor(Math.random() * (chunkSize[1] - chunkSize[0] + 1)) + chunkSize[0];
    chunks.push(text.slice(i, i + size));
    i += size;
  }
  return chunks;
}

// ── Event Dispatch ──
export function dispatchEvent(ctx: SimContext, evt: SimEvent): void {
  switch (evt.kind) {
    case 'wait':
      // handled by runner
      break;
    case 'start_message':
      ctx.setMessages((prev) => [
        ...prev,
        { ...evt.message, segments: evt.message.segments ?? [] },
      ]);
      break;
    case 'append_text':
      ctx.setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== evt.messageId) return m;
          const nextSegments: MessageSegment[] = [...(m.segments || [])];
          const last = nextSegments[nextSegments.length - 1];
          if (last && last.kind === 'text') {
            nextSegments[nextSegments.length - 1] = { kind: 'text', text: last.text + evt.delta };
          } else {
            nextSegments.push({ kind: 'text', text: evt.delta });
          }
          return {
            ...m,
            content: m.content + evt.delta,
            segments: nextSegments,
            isStreaming: true,
          };
        })
      );
      break;
    case 'end_message':
      ctx.setMessages((prev) =>
        prev.map((m) => (m.id === evt.messageId ? { ...m, isStreaming: false } : m))
      );
      break;
    case 'patch_message':
      ctx.setMessages((prev) =>
        prev.map((m) => (m.id === evt.messageId ? { ...m, ...evt.patch } : m))
      );
      break;
    case 'add_tool_call':
      ctx.setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== evt.messageId) return m;
          // Auto-stamp `runningSince` for running tool calls so the UI can
          // tick a live duration without each scenario having to know the
          // host's clock.
          const stamped: ToolCall = {
            ...evt.toolCall,
            runningSince:
              evt.toolCall.status === 'running'
                ? evt.toolCall.runningSince ?? Date.now()
                : evt.toolCall.runningSince,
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
        })
      );
      break;
    case 'update_tool_call':
      ctx.setMessages((prev) =>
        prev.map((m) =>
          m.id === evt.messageId
            ? {
                ...m,
                toolCalls: (m.toolCalls || []).map((tc) => {
                  if (tc.id !== evt.toolCallId) return tc;
                  const merged: ToolCall = { ...tc, ...evt.patch };
                  // Starting to run → stamp runningSince; leaving running → clear it.
                  if (evt.patch.status === 'running' && !merged.runningSince) {
                    merged.runningSince = Date.now();
                  }
                  if (
                    (evt.patch.status === 'completed' ||
                      evt.patch.status === 'failed') &&
                    tc.status === 'running'
                  ) {
                    merged.runningSince = undefined;
                  }
                  return merged;
                }),
              }
            : m
        )
      );
      break;
    case 'add_todo':
      ctx.setTodos((prev) => [...prev, evt.todo]);
      break;
    case 'update_todo':
      ctx.setTodos((prev) => prev.map((t) => (t.id === evt.todoId ? { ...t, ...evt.patch } : t)));
      break;
    case 'set_todos':
      ctx.setTodos(evt.todos);
      break;
    case 'add_changelog_entry':
      ctx.setChangelogEntries((prev) => [...prev, evt.entry]);
      break;
    case 'set_changelog':
      ctx.setChangelogEntries(evt.entries);
      break;
    case 'update_changelog_entry':
      ctx.setChangelogEntries((prev) =>
        prev.map((e) => (e.id === evt.entryId ? { ...e, ...evt.patch } : e))
      );
      break;
    case 'open_plan':
      ctx.setPlan(evt.plan);
      ctx.setPlanSteps(evt.plan.steps);
      ctx.openPlanTab(evt.planRef);
      break;
    case 'update_plan_markdown':
      ctx.setPlan((prev) => (prev ? { ...prev, markdown: evt.markdown } : prev));
      break;
    case 'patch_plan_step':
      ctx.setPlanSteps((prev) => prev.map((s) => (s.id === evt.stepId ? { ...s, ...evt.patch } : s)));
      ctx.setPlan((prev) =>
        prev
          ? { ...prev, steps: prev.steps.map((s) => (s.id === evt.stepId ? { ...s, ...evt.patch } : s)) }
          : prev
      );
      break;
    case 'set_plan_steps':
      ctx.setPlanSteps(evt.steps);
      ctx.setPlan((prev) => (prev ? { ...prev, steps: evt.steps } : prev));
      break;
    case 'set_context':
      ctx.setContextUsed(evt.used);
      break;
    case 'open_build_summary':
      ctx.openBuildSummaryTab(evt.buildRef);
      break;
    case 'clarify':
      ctx.setMessages((prev) =>
        prev.map((m) =>
          m.id === evt.messageId ? { ...m, clarificationQuestions: evt.questions } : m
        )
      );
      break;
    case 'set_mode':
      ctx.setMode(evt.mode);
      break;
    case 'add_todo_snapshot_message': {
      // Inject the todo snapshot as a segment into the target message
      // so it renders inline within the same assistant bubble — not as
      // a separate card with its own avatar.
      const snapshotSeg: MessageSegment = {
        kind: 'todo-snapshot',
        todos: evt.todos,
        title: evt.title,
      };
      ctx.setMessages((prev) =>
        prev.map((m) =>
          m.id === evt.messageId
            ? { ...m, segments: [...(m.segments ?? []), snapshotSeg] }
            : m
        )
      );
      break;
    }
    case 'start_thinking': {
      // Initialize thinking content on the message and mark as streaming
      const thinkSeg: MessageSegment = {
        kind: 'thinking',
        text: '',
        isStreaming: true,
      };
      ctx.setMessages((prev) =>
        prev.map((m) =>
          m.id === evt.messageId
            ? {
                ...m,
                thinkingContent: '',
                isThinkingStreaming: true,
                segments: [...(m.segments ?? []), thinkSeg],
              }
            : m
        )
      );
      break;
    }
    case 'append_thinking': {
      ctx.setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== evt.messageId) return m;
          const newThinking = (m.thinkingContent ?? '') + evt.delta;
          // Also update the thinking segment in segments array
          const newSegments = (m.segments ?? []).map((seg) =>
            seg.kind === 'thinking' && seg.isStreaming
              ? { ...seg, text: (seg.text ?? '') + evt.delta }
              : seg
          );
          return { ...m, thinkingContent: newThinking, segments: newSegments };
        })
      );
      break;
    }
    case 'end_thinking': {
      ctx.setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== evt.messageId) return m;
          // Mark thinking as no longer streaming
          const newSegments = (m.segments ?? []).map((seg) =>
            seg.kind === 'thinking'
              ? { ...seg, isStreaming: false }
              : seg
          );
          return { ...m, isThinkingStreaming: false, segments: newSegments };
        })
      );
      break;
    }
    case 'await_approval':
      // handled by runner loop (polls ctx.pendingApprovals)
      break;
    case 'toast':
      ctx.toast({ title: evt.title, description: evt.description, variant: evt.variant });
      break;

    // ── Multi-agent dispatch ──
    case 'spawn_agent': {
      const agentSeg: MessageSegment = {
        kind: 'agent',
        agentId: evt.agent.id,
        agentName: evt.agent.name,
        agentType: evt.agent.type,
        task: evt.agent.task,
        status: 'running',
      };
      ctx.setMessages((prev) =>
        prev.map((m) =>
          m.id !== evt.messageId ? m : {
            ...m,
            subAgents: [...(m.subAgents ?? []), evt.agent],
            segments: [...(m.segments ?? []), agentSeg],
          }
        )
      );
      break;
    }
    case 'agent_tool_call':
      ctx.setMessages((prev) =>
        prev.map((m) =>
          m.id !== evt.messageId ? m : {
            ...m,
            subAgents: (m.subAgents ?? []).map((a) =>
              a.id !== evt.agentId ? a : {
                ...a,
                toolCalls: [...(a.toolCalls ?? []), evt.toolCall],
              }
            ),
          }
        )
      );
      break;
    case 'agent_tool_update':
      ctx.setMessages((prev) =>
        prev.map((m) =>
          m.id !== evt.messageId ? m : {
            ...m,
            subAgents: (m.subAgents ?? []).map((a) =>
              a.id !== evt.agentId ? a : {
                ...a,
                toolCalls: (a.toolCalls ?? []).map((tc) =>
                  tc.id !== evt.toolCallId ? tc : { ...tc, ...evt.patch }
                ),
              }
            ),
          }
        )
      );
      break;
    case 'agent_complete':
      ctx.setMessages((prev) =>
        prev.map((m) =>
          m.id !== evt.messageId ? m : {
            ...m,
            subAgents: (m.subAgents ?? []).map((a) =>
              a.id !== evt.agentId ? a : { ...a, status: 'completed', output: evt.output }
            ),
            segments: (m.segments ?? []).map((seg) =>
              seg.kind === 'agent' && seg.agentId === evt.agentId
                ? { ...seg, status: 'completed' as const, output: evt.output }
                : seg
            ),
          }
        )
      );
      break;
  }
}

// ── Scenario Runner ──
export type Scenario = (input: { ctx: SimContext; payload?: unknown }) => AsyncGenerator<SimEvent, void, unknown>;

export class SimulationEngine {
  private ctx: SimContext;
  private aborted = false;
  private running = false;

  constructor(ctx: SimContext) {
    this.ctx = ctx;
  }

  updateContext(ctx: SimContext) {
    this.ctx = ctx;
  }

  isRunning(): boolean {
    return this.running;
  }

  abort() {
    this.aborted = true;
  }

  /** Request the current scenario run to stop at the next cooperative checkpoint. */
  stop() {
    this.aborted = true;
  }

  async run(scenario: Scenario, payload?: unknown): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.aborted = false;
    try {
      const gen = scenario({ ctx: this.ctx, payload });
      for await (const evt of gen) {
        if (this.aborted) break;
        if (evt.kind === 'wait') {
          await cancelableSleep(evt.ms, () => this.aborted);
        } else if (evt.kind === 'await_approval') {
          // Poll until the host writes a decision into ctx.pendingApprovals or we time out.
          const decision = await this.awaitApproval(evt.toolCallId);
          // Expose the decision back to the scenario via ctx for post-approval branching.
          if (this.ctx.lastApproval) {
            this.ctx.lastApproval[evt.toolCallId] = decision;
          }
        } else {
          dispatchEvent(this.ctx, evt);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async awaitApproval(toolCallId: string): Promise<ApprovalDecision> {
    const timeoutMs = 60_000;
    const pollMs = 100;
    const start = Date.now();
    while (!this.aborted) {
      const bag = this.ctx.pendingApprovals;
      if (bag && bag[toolCallId]) {
        const decision = bag[toolCallId];
        delete bag[toolCallId];
        return decision;
      }
      if (Date.now() - start > timeoutMs) return 'denied';
      await sleep(pollMs);
    }
    return 'denied';
  }
}

/** Sleep that periodically checks a cancellation flag so Stop feels instant. */
async function cancelableSleep(ms: number, isCanceled: () => boolean): Promise<void> {
  const step = 80;
  let remaining = ms;
  while (remaining > 0) {
    if (isCanceled()) return;
    const wait = Math.min(step, remaining);
    await sleep(wait);
    remaining -= wait;
  }
}

// ── Stream a string as append_text events ──
export async function* streamText(
  messageId: string,
  text: string,
  opts: { chunkSize?: [number, number]; perCharMs?: [number, number] } = {}
): AsyncGenerator<SimEvent, void, unknown> {
  const { chunkSize = [3, 7], perCharMs = [8, 22] } = opts;
  const chunks = streamChunks(text, chunkSize);
  for (const chunk of chunks) {
    yield { kind: 'append_text', messageId, delta: chunk };
    const ms = Math.floor(Math.random() * (perCharMs[1] - perCharMs[0] + 1)) + perCharMs[0];
    yield { kind: 'wait', ms: ms * chunk.length };
  }
}

// ── Stream thinking text (AI chain-of-thought reasoning) ──
export async function* streamThinking(
  messageId: string,
  text: string,
  opts: { chunkSize?: [number, number]; perCharMs?: [number, number] } = {}
): AsyncGenerator<SimEvent, void, unknown> {
  const { chunkSize = [3, 6], perCharMs = [5, 15] } = opts;
  yield { kind: 'start_thinking', messageId };
  const chunks = streamChunks(text, chunkSize);
  for (const chunk of chunks) {
    yield { kind: 'append_thinking', messageId, delta: chunk };
    const ms = Math.floor(Math.random() * (perCharMs[1] - perCharMs[0] + 1)) + perCharMs[0];
    yield { kind: 'wait', ms: ms * chunk.length };
  }
  yield { kind: 'end_thinking', messageId };
}
