/**
 * Agent service — backend abstraction for all AI agent operations.
 *
 * In Tauri mode, this invokes Rust commands and listens for events.
 * In development / browser mode, this delegates to the simulation service.
 */

import type {
  ChatMessage, Mode, AttachedFile, ToolCall, SubAgent,
  ClarificationAnswer, PlanReference, BuildSummaryReference,
} from '@/types';

// ── Event types from backend ────────────────────────────────────────────────

export interface StreamChunkEvent {
  session_id: string;
  message_id: string;
  content: string;
}

export interface ToolCallEvent {
  session_id: string;
  message_id: string;
  tool_call_id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ToolResultEvent {
  session_id: string;
  message_id: string;
  tool_call_id: string;
  name: string;
  result: string;
  is_error: boolean;
}

export interface AssistantMessageCreatedEvent {
  session_id: string;
  message_id: string;
}

export interface AssistantMessageFinalizedEvent {
  session_id: string;
  message_id: string;
}

export type SubagentActivityPayload =
  | { kind: 'text_delta'; text: string }
  | { kind: 'tool_call'; tool_call_id: string; name: string; arguments: Record<string, unknown> }
  | { kind: 'tool_result'; tool_call_id: string; name: string; result: string; is_error: boolean };

export interface SubagentActivityEvent {
  session_id: string;
  message_id: string;
  parent_tool_call_id: string;
  subagent_type: string;
  activity: SubagentActivityPayload;
}

export interface CommandApprovalNeededEvent {
  session_id: string;
  message_id: string;
  tool_call_id: string;
  command: string;
}

// ── Send message options ────────────────────────────────────────────────────

export interface SendMessageOptions {
  sessionId: string;
  message: string;
  attachedFiles?: AttachedFile[];
  mode: Mode;
  apiKey?: string;
  clarificationAnswers?: ClarificationAnswer[];
}

// ── Subagent spawn options ──────────────────────────────────────────────────

export interface SpawnSubagentOptions {
  sessionId: string;
  type: string;
  task: string;
  parentToolCallId?: string;
}

// ── Service interface ───────────────────────────────────────────────────────

export interface AgentService {
  sendMessage: (options: SendMessageOptions) => Promise<string>;
  abortSession: (sessionId: string) => Promise<void>;
  getSessionMessages: (sessionId: string) => Promise<ChatMessage[]>;
  spawnSubagent: (options: SpawnSubagentOptions) => Promise<string>;
}

// ── Tauri implementation ────────────────────────────────────────────────────

class TauriAgentService implements AgentService {
  async sendMessage(options: SendMessageOptions): Promise<string> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string>('send_message', {
      sessionId: options.sessionId,
      message: options.message,
      attachedFiles: options.attachedFiles,
      apiKey: options.apiKey,
      mode: options.mode,
    });
  }

  async abortSession(sessionId: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke('abort_session', { sessionId });
  }

  async getSessionMessages(sessionId: string): Promise<ChatMessage[]> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<ChatMessage[]>('get_session_messages', { sessionId });
  }

  async spawnSubagent(options: SpawnSubagentOptions): Promise<string> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string>('spawn_subagent', { ...options });
  }
}

// ── Event listener helpers ──────────────────────────────────────────────────

export async function listenStreamChunk(
  handler: (event: StreamChunkEvent) => void
): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<StreamChunkEvent>('stream_chunk', (e) => handler(e.payload));
}

export async function listenToolCall(
  handler: (event: ToolCallEvent) => void
): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<ToolCallEvent>('tool_call', (e) => handler(e.payload));
}

export async function listenToolResult(
  handler: (event: ToolResultEvent) => void
): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<ToolResultEvent>('tool_result', (e) => handler(e.payload));
}

export async function listenAssistantMessageCreated(
  handler: (event: AssistantMessageCreatedEvent) => void
): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<AssistantMessageCreatedEvent>('assistant_message_created', (e) => handler(e.payload));
}

export async function listenAssistantMessageFinalized(
  handler: (event: AssistantMessageFinalizedEvent) => void
): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<AssistantMessageFinalizedEvent>('assistant_message_finalized', (e) => handler(e.payload));
}

export async function listenSubagentActivity(
  handler: (event: SubagentActivityEvent) => void
): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<SubagentActivityEvent>('subagent_activity', (e) => handler(e.payload));
}

export async function listenCommandApprovalNeeded(
  handler: (event: CommandApprovalNeededEvent) => void
): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event');
  return listen<CommandApprovalNeededEvent>('command_approval_needed', (e) => handler(e.payload));
}

// ── Singleton ───────────────────────────────────────────────────────────────

let _instance: AgentService | null = null;

export function getAgentService(): AgentService {
  if (!_instance) {
    _instance = new TauriAgentService();
  }
  return _instance;
}

export function setAgentService(service: AgentService): void {
  _instance = service;
}
