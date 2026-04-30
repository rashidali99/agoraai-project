export type Mode = 'plan' | 'build' | 'explain' | 'review' | 'debug';

export type MessageRole = 'user' | 'assistant';

export type ToolCallStatus = 'running' | 'completed' | 'failed' | 'pending-approval';

export type ToolCallType =
  | 'read_file' | 'write_file' | 'create_file' | 'edit_file'
  | 'run_command' | 'search_files' | 'delete_file'
  | 'web_search' | 'list_files' | 'spawn_agent';

export type AgentType = 'architect' | 'coder' | 'reviewer' | 'researcher' | 'compaction';

export interface SubAgent {
  id: string;
  name: string;
  type: AgentType;
  task: string;
  status: 'running' | 'completed' | 'failed';
  toolCalls?: ToolCall[];
  output?: string;
}

export interface ToolCallDiff {
  path: string;
  lines: DiffLine[];
}

export interface ToolCall {
  id: string;
  type: ToolCallType;
  status: ToolCallStatus;
  target: string; // file path or command
  /** Human-readable name for display (e.g. 'ReadFile', 'WriteFile') */
  name?: string;
  /** Short description of the tool call input for display */
  input?: string;
  diff?: ToolCallDiff;
  output?: string;
  duration?: number;
  requiresApproval?: boolean; // for run_command
  isWhitelisted?: boolean; // workspace-level permission
  /** Full stdout/stderr blob for run_command — rendered in the expandable
   *  terminal drawer under the tool call line. */
  stdout?: string;
  /** Per-file accept / reject decision on the inline diff. `null` = pending. */
  accepted?: boolean | null;
  /** Unix ms when the tool call went into `running` state. Used by the UI to
   *  live-tick a "Running… 3.2s" indicator so long commands feel alive. */
  runningSince?: number;
}

export interface FileChange {
  path: string;
  added: number;
  removed: number;
  status: 'added' | 'modified' | 'deleted';
  accepted?: boolean | null; // null = pending, true = accepted, false = rejected
}

export interface DiffLine {
  type: 'add' | 'remove' | 'context';
  content: string;
  lineNumber: number;
}

export interface FileDiff {
  path: string;
  lines: DiffLine[];
}

export interface TodoItem {
  id: string;
  text: string;
  status: 'current' | 'completed' | 'pending';
}

export interface PlanStep {
  id: string;
  number: number;
  title: string;
  description: string;
  status: 'pending' | 'in-progress' | 'completed';
  comment?: string;
  selectionComment?: SelectionComment;
  files?: PlanStepFile[];
  callout?: 'important' | 'note' | 'warn';
}

export interface PlanStepFile {
  path: string;
  action: 'create' | 'edit' | 'delete';
  summary?: string;
}

export interface Plan {
  id: string;
  title: string;
  markdown: string;
  steps: PlanStep[];
}

export interface SelectionComment {
  id?: string;
  text: string;
  selectedText?: string;
  anchorHash?: string;
  timestamp: string;
  status?: 'pending' | 'resolved';
}

export interface BuildLog {
  id: string;
  type: 'read' | 'write' | 'command' | 'info';
  message: string;
  details?: string;
  timestamp: string;
}

export interface PlanReference {
  id: string;
  title: string;
  autoOpen?: boolean;
}

export interface BuildSummaryReference {
  id: string;
  title: string;
  autoOpen?: boolean;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  options?: string[];
  multiSelect?: boolean;
  allowOther?: boolean;
}

export interface ClarificationAnswer {
  questionId: string;
  answers: string[];
  otherText?: string;
}

/**
 * A single segment in an assistant message. Segments preserve the original
 * insertion order so narration and tool calls render interleaved in the
 * chat bubble (Cursor-style agentic loop), rather than all text on top and
 * all tool calls underneath.
 */
export type MessageSegment =
  | { kind: 'text'; text: string }
  | { kind: 'tool'; toolCallId: string }
  | { kind: 'todo-snapshot'; todos: TodoItem[]; title: string }
  | { kind: 'thinking'; text: string; isStreaming?: boolean }
  | { kind: 'agent'; agentId: string; agentName: string; agentType: AgentType; task: string; status: 'running' | 'completed' | 'failed'; output?: string };

export interface AttachedSnippet {
  id: string;
  filePath: string;
  content: string;
  startLine: number;
  endLine: number;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  toolCalls?: ToolCall[];
  /** Ordered segments of text and tool-call references. When present,
   *  `ChatMessage` renders these in order instead of the legacy
   *  "content first, tool calls after" layout. */
  segments?: MessageSegment[];
  isStreaming?: boolean;
  planRef?: PlanReference;
  buildSummaryRef?: BuildSummaryReference;
  clarificationQuestions?: ClarificationQuestion[];
  clarificationSubmitted?: boolean;
  /** The user's answers to clarification questions — displayed inline on the
   *  AI side (not as a separate user bubble), matching the Cursor-style agentic
   *  loop where Q&A stays within the assistant response. */
  clarificationAnswers?: ClarificationAnswer[];
  /** Inline todos snapshot rendered as a card in the AI message. */
  todoSnapshot?: TodoItem[];
  todoSnapshotTitle?: string;
  /** Images the user attached to this message (previewed in chat). */
  attachedImages?: AttachedImage[];
  /** Workspace files the user @-tagged on this message (pills above the bubble). */
  attachedFiles?: WorkspaceFile[];
  /** Code snippets the user attached to this message (pills above the bubble). */
  attachedSnippets?: AttachedSnippet[];
  /** AI thinking/reasoning content — shown as an expandable collapsible block
   *  above the main message content. Streams in real-time when the model is
   *  using extended thinking (e.g. Claude, o1). */
  thinkingContent?: string;
  /** Whether the thinking content is still being streamed. */
  isThinkingStreaming?: boolean;
  /** Sub-agents spawned by this assistant message (multi-agent mode). */
  subAgents?: SubAgent[];
}

export interface AttachedImage {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  /** base64 data: URL, used for display and (eventually) upload. */
  dataUrl: string;
  width?: number;
  height?: number;
}

export type ReviewPolicy = 'auto' | 'manual';

export type ThinkingLevel = 'low' | 'medium' | 'high';

export interface ContextBreakdown {
  /** Total tokens currently in-context. */
  used: number;
  /** Model's max context window. */
  limit: number;
  /** Tokens reserved for the next model response. */
  reservedForResponse: number;
  /** System prompt / instructions. */
  systemInstructions: number;
  /** Tool definitions / schemas. */
  toolDefinitions: number;
  /** Prior chat messages (user + assistant). */
  messages: number;
  /** Attached/indexed workspace files. */
  files: number;
  /** Tool output already placed in context. */
  toolResults: number;
}

export interface Session {
  id: string;
  name: string;
  timestamp: string;
  isActive?: boolean;
  messages: ChatMessage[];
  mode: Mode;
  todos: TodoItem[];
  planSteps?: PlanStep[];
  contextUsed: number;
  contextLimit: number;
}

export interface Project {
  id: string;
  name: string;
  icon: string;
  sessions: Session[];
  isExpanded?: boolean;
}

export interface SupportedProvider {
  id: string;
  name: string;
  description: string;
  baseUrl: string;
  models: string[];
  defaultModel: string;
  icon: string; // emoji or letter
  docsUrl: string;
}

export type ProviderType = 'openai' | 'claude' | 'gemini' | 'custom';

export interface Provider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  isEnabled: boolean;
  isActive: boolean;
  /** @deprecated use isEnabled */
  enabled?: boolean;
  type: ProviderType;
  endpoint?: string;
  supportedProviderId?: string; // links to SupportedProvider
}

export interface MCPTool {
  name: string;
  description: string;
  isEnabled: boolean;
  permissions: {
    read: boolean;
    write: boolean;
    execute: boolean;
  };
}

export interface MCPServer {
  id: string;
  name: string;
  transport: 'stdio' | 'sse';
  /** @deprecated use transport */
  transportType?: 'stdio' | 'sse';
  status: 'connected' | 'disconnected' | 'error';
  tools: MCPTool[];
  configPath: string;
}

export interface AgentSkill {
  id: string;
  name: string;
  description: string;
  type: 'agent' | 'skill';
  source: string;
  isEnabled: boolean;
  content?: string; // markdown content
  code?: string; // raw markdown code
}

export interface DetectedConfig {
  path: string;
  type: 'agents' | 'skills' | 'mcp' | 'cursor' | 'opencode' | 'github';
  exists: boolean;
  priority: number; // lower = higher priority
}

export interface ChangelogEntry {
  id: string;
  filePath: string;
  added: number;
  removed: number;
  status: 'added' | 'modified' | 'deleted';
  diff: FileDiff;
  accepted?: boolean | null;
}

export interface FlowReportStep {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  type: 'tool' | 'file' | 'command' | 'info';
}

export interface FlowReport {
  id: string;
  title: string;
  steps: FlowReportStep[];
  filesChanged: FileChange[];
  summary: {
    duration: string;
    filesModified: number;
    toolsUsed: number;
    linesAdded: number;
    linesRemoved: number;
  };
}

export interface CommandItem {
  id: string;
  name: string;
  shortcut: string;
  description: string;
}

export interface WorkspaceFile {
  id: string;
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: WorkspaceFile[];
}

export type IndexingState = 'idle' | 'indexing' | 'ready' | 'error' | 'stale';

export interface IndexingStatus {
  state: IndexingState;
  totalFiles: number;
  indexedFiles: number;
  lastSync?: string;
  sizeMb?: number;
  /** Settings toggles exposed in the popover */
  enabled: boolean;
  indexGitignored: boolean;
  message?: string;
}

export type AppView = 'chat' | 'settings' | 'onboarding';

export interface TabItem {
  id: string;
  type: 'chat' | 'plan' | 'flow-report' | 'file';
  title: string;
  isClosable: boolean;
  filePath?: string; // for file tabs, the file path to display
}
