export type ChatMode = "plan" | "build";

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  result?: string;
  isError?: boolean;
  isRunning?: boolean;
  /** Populated for `spawn_subagent` calls. */
  subagent?: SubagentState;
}

export type SubagentType = "explore" | "general";

export interface SubagentToolEntry {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  result?: string;
  isError?: boolean;
  isRunning?: boolean;
}

export interface SubagentState {
  type: SubagentType;
  /** Streaming "thinking" text from the subagent. */
  text: string;
  /** Tool calls the subagent made, in order. */
  tools: SubagentToolEntry[];
  /** Set when the subagent has finished. Equal to `text` trimmed on success. */
  finalResult?: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
  toolCalls?: ToolCall[];
  attachedFiles?: string[];
  error?: string;
}

export interface FileNode {
  name: string;
  path: string;
  is_directory: boolean;
}

export interface ChangeInfo {
  id: string;
  path: string;
  has_original: boolean;
  timestamp: string;
}

export interface ChangeDetail {
  id: string;
  path: string;
  original_content: string | null;
  new_content: string;
  timestamp: string;
}

export interface AttachedFile {
  path: string;
  content: string;
}

export interface Session {
  id: string;
  workspace_path: string;
  mode: ChatMode;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export type DiagnosticSeverity = "error" | "warning" | "info" | "hint";

export interface Diagnostic {
  path: string;
  line: number;
  column: number;
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  source: string;
}

export interface DiagnosticToolRun {
  tool: string;
  ok: boolean;
  note: string;
  duration_ms: number;
}

export interface DiagnosticsReport {
  diagnostics: Diagnostic[];
  tools_run: DiagnosticToolRun[];
  workspace: string;
}

// ---------- Workspace indexing ----------

export type IndexPhase =
  | "walking"
  | "chunking"
  | "embedding"
  | "done"
  | "error";

export interface IndexProgress {
  workspace_path: string;
  phase: IndexPhase;
  files_seen: number;
  files_indexed: number;
  chunks_written: number;
  chunks_embedded: number;
  chunks_pending_embeddings: number;
  message?: string | null;
}

export interface IndexStats {
  total_files: number;
  total_chunks: number;
  chunks_with_embedding: number;
  workspace_path: string;
}

export interface SearchHit {
  path: string;
  start_line: number;
  end_line: number;
  snippet: string;
  score: number;
}

/** Raw row from the backend's `messages` table. */
export interface StoredMessageDto {
  id: string;
  session_id: string;
  order_index: number;
  role: "user" | "assistant" | "tool";
  content: string | null;
  tool_calls:
    | Array<{ id: string; name: string; arguments: string }>
    | null;
  tool_call_id: string | null;
  is_error: boolean;
  attached_files: string[] | null;
  created_at: string;
}
