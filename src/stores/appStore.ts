import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  AttachedFile,
  ChangeDetail,
  ChangeInfo,
  ChatMode,
  DiagnosticsReport,
  FileNode,
  IndexProgress,
  IndexStats,
  Message,
  Session,
  StoredMessageDto,
  SubagentState,
  SubagentToolEntry,
  SubagentType,
  ToolCall,
} from "../types";

interface StreamChunkEvent { session_id: string; message_id: string; content: string }
interface ToolCallEvent { session_id: string; message_id: string; tool_call_id: string; name: string; arguments: Record<string, unknown> }
interface ToolResultEvent { session_id: string; message_id: string; tool_call_id: string; name: string; result: string; is_error: boolean }
interface AssistantMessageCreatedEvent { session_id: string; message_id: string }
interface AssistantMessageFinalizedEvent { session_id: string; message_id: string }

type SubagentActivityPayload =
  | { kind: "text_delta"; text: string }
  | { kind: "tool_call"; tool_call_id: string; name: string; arguments: Record<string, unknown> }
  | { kind: "tool_result"; tool_call_id: string; name: string; result: string; is_error: boolean };

interface SubagentActivityEvent {
  session_id: string;
  message_id: string;
  parent_tool_call_id: string;
  subagent_type: SubagentType;
  activity: SubagentActivityPayload;
}

interface AppStore {
  // Chat composer
  input: string;
  isLoading: boolean;
  mode: ChatMode;
  apiKey: string;
  attachedFiles: AttachedFile[];

  // Sessions
  sessions: Session[];
  currentSessionId: string | null;
  messages: Message[]; // messages of the current session

  // Workspace
  workspace: string | null;
  rootFiles: FileNode[];
  expanded: Record<string, FileNode[] | undefined>;
  expandedOpen: Set<string>;
  selectedFile: string | null;
  selectedFileContent: string | null;

  // Changes
  changes: ChangeInfo[];
  activeChange: ChangeDetail | null;

  // Diagnostics
  diagnostics: DiagnosticsReport | null;
  isRunningDiagnostics: boolean;

  // Workspace index
  indexStats: IndexStats | null;
  indexProgress: IndexProgress | null;
  isIndexing: boolean;
  isEmbedding: boolean;

  // UI
  sidebarView: "files" | "changes" | "chats" | "problems";
  sidebarCollapsed: boolean;
  commandPaletteOpen: boolean;
  settingsOpen: boolean;
  codeSearchOpen: boolean;
  onboardingOpen: boolean;
  /** Path of the file currently open in the inline editor tab, if any. */
  openFilePath: string | null;
  focusInputRequest: number;
  theme: "dark" | "midnight" | "dim";

  // ---------- Composer actions ----------
  setInput: (v: string) => void;
  setApiKey: (v: string) => void;
  setMode: (m: ChatMode) => void;
  toggleMode: () => void;

  attachFile: (path: string) => Promise<void>;
  removeAttachedFile: (path: string) => void;
  clearAttachedFiles: () => void;

  // ---------- Workspace actions ----------
  selectWorkspace: (path: string) => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  toggleFolder: (path: string) => Promise<void>;
  openFile: (path: string) => Promise<void>;
  closeFile: () => void;

  // ---------- Sessions ----------
  refreshSessions: () => Promise<void>;
  newSession: (opts?: { mode?: ChatMode; title?: string }) => Promise<string>;
  switchSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  renameSession: (id: string, title: string) => Promise<void>;

  // ---------- Diagnostics ----------
  runDiagnostics: () => Promise<void>;

  // ---------- Workspace index ----------
  refreshIndexStats: () => Promise<void>;
  reindexWorkspace: () => Promise<void>;
  buildSemanticIndex: () => Promise<void>;

  // ---------- UI ----------
  setSidebarView: (v: "files" | "changes" | "chats" | "problems") => void;
  toggleSidebar: () => void;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  openCodeSearch: () => void;
  closeCodeSearch: () => void;
  openOnboarding: () => void;
  closeOnboarding: () => void;
  setOpenFilePath: (path: string | null) => void;
  setTheme: (t: "dark" | "midnight" | "dim") => void;
  requestFocusInput: () => void;

  // ---------- Changes ----------
  refreshChanges: () => Promise<void>;
  loadChangeDetail: (id: string) => Promise<void>;
  setActiveChange: (c: ChangeDetail | null) => void;
  acceptChange: (id: string) => Promise<void>;
  rejectChange: (id: string) => Promise<void>;
  acceptAll: () => Promise<void>;
  rejectAll: () => Promise<void>;

  sendMessage: () => Promise<void>;

  initialize: () => Promise<void>;
}

/**
 * Reconstructs UI-facing `Message[]` from the raw stored rows.
 *
 * IMPORTANT: a single user turn may produce multiple assistant DB rows when
 * the model loops between "text → tool → text". We collapse all consecutive
 * assistant/tool rows (between two user rows) into ONE assistant UI bubble
 * so the user sees a single cohesive reply.
 */
function reconstructMessages(rows: StoredMessageDto[]): Message[] {
  const messages: Message[] = [];
  let currentAssistant: Message | null = null;
  const toolCallOwner = new Map<string, Message>(); // tool_call_id -> UI assistant

  for (const row of rows) {
    if (row.role === "user") {
      currentAssistant = null;
      messages.push({
        id: row.id,
        role: "user",
        content: row.content ?? "",
        attachedFiles: row.attached_files ?? undefined,
      });
    } else if (row.role === "assistant") {
      const newToolCalls: ToolCall[] = (row.tool_calls ?? []).map((tc) => {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(tc.arguments || "{}");
        } catch {
          /* ignore */
        }
        return { id: tc.id, name: tc.name, arguments: parsedArgs, isRunning: false };
      });

      if (currentAssistant) {
        if (row.content) {
          currentAssistant.content = currentAssistant.content
            ? currentAssistant.content + "\n\n" + row.content
            : row.content;
        }
        if (newToolCalls.length) {
          currentAssistant.toolCalls = [
            ...(currentAssistant.toolCalls ?? []),
            ...newToolCalls,
          ];
        }
      } else {
        currentAssistant = {
          id: row.id,
          role: "assistant",
          content: row.content ?? "",
          toolCalls: newToolCalls.length ? newToolCalls : undefined,
        };
        messages.push(currentAssistant);
      }
      for (const tc of newToolCalls) toolCallOwner.set(tc.id, currentAssistant);
    } else if (row.role === "tool" && row.tool_call_id) {
      const owner = toolCallOwner.get(row.tool_call_id);
      if (!owner?.toolCalls) continue;
      owner.toolCalls = owner.toolCalls.map((tc) =>
        tc.id === row.tool_call_id
          ? { ...tc, result: row.content ?? "", isError: row.is_error, isRunning: false }
          : tc
      );
    }
  }

  return messages;
}

let initialized = false;

function derivedTitleFrom(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "New chat";
  const firstLine = trimmed.split(/\r?\n/, 1)[0];
  if (firstLine.length <= 48) return firstLine;
  return firstLine.slice(0, 45) + "…";
}

export const useAppStore = create<AppStore>((set, get) => ({
  input: "",
  isLoading: false,
  mode: (localStorage.getItem("agora_mode") as ChatMode) || "build",
  apiKey: localStorage.getItem("openai_api_key") || "",
  attachedFiles: [],

  sessions: [],
  currentSessionId: null,
  messages: [],

  workspace: null,
  rootFiles: [],
  expanded: {},
  expandedOpen: new Set(),
  selectedFile: null,
  selectedFileContent: null,

  changes: [],
  activeChange: null,

  diagnostics: null,
  isRunningDiagnostics: false,

  indexStats: null,
  indexProgress: null,
  isIndexing: false,
  isEmbedding: false,

  sidebarView: "chats",
  sidebarCollapsed: false,
  commandPaletteOpen: false,
  settingsOpen: false,
  codeSearchOpen: false,
  // Only show onboarding for genuinely fresh users — if they already have an
  // API key saved, they've clearly been here before and the modal would just
  // get in the way (including stealing z-order from the command palette).
  onboardingOpen:
    typeof localStorage !== "undefined" &&
    !localStorage.getItem("agora_onboarded") &&
    !localStorage.getItem("openai_api_key"),
  openFilePath: null,
  focusInputRequest: 0,
  theme: (localStorage.getItem("agora_theme") as "dark" | "midnight" | "dim" | null) ?? "dark",

  setInput: (v) => set({ input: v }),
  setApiKey: (v) => {
    localStorage.setItem("openai_api_key", v);
    set({ apiKey: v });
  },
  setMode: (m) => {
    localStorage.setItem("agora_mode", m);
    set({ mode: m });
  },
  toggleMode: () => {
    const next: ChatMode = get().mode === "plan" ? "build" : "plan";
    get().setMode(next);
  },

  attachFile: async (path) => {
    try {
      const content = await invoke<string>("read_file", { path });
      set((s) => ({
        attachedFiles: [
          ...s.attachedFiles.filter((f) => f.path !== path),
          { path, content },
        ],
      }));
    } catch (e) {
      console.error("attachFile failed:", e);
    }
  },
  removeAttachedFile: (path) =>
    set((s) => ({ attachedFiles: s.attachedFiles.filter((f) => f.path !== path) })),
  clearAttachedFiles: () => set({ attachedFiles: [] }),

  selectWorkspace: async (path) => {
    await invoke("set_workspace", { path });
    set({
      workspace: path,
      rootFiles: [],
      expanded: {},
      expandedOpen: new Set(),
      selectedFile: null,
      selectedFileContent: null,
      changes: [],
      activeChange: null,
      diagnostics: null,
      isRunningDiagnostics: false,
      indexStats: null,
      indexProgress: null,
      isIndexing: true, // indexing kicks off automatically in backend
      isEmbedding: false,
      openFilePath: null,
      sessions: [],
      currentSessionId: null,
      messages: [],
    });
    await get().refreshWorkspace();
    await get().refreshSessions();
  },

  refreshWorkspace: async () => {
    try {
      const roots = await invoke<FileNode[]>("list_directory_tree");
      set({ rootFiles: roots });
    } catch (e) {
      console.error("refreshWorkspace failed:", e);
    }
  },

  toggleFolder: async (path) => {
    const open = get().expandedOpen;
    if (open.has(path)) {
      const next = new Set(open);
      next.delete(path);
      set({ expandedOpen: next });
      return;
    }
    try {
      const children = await invoke<FileNode[]>("list_directory", { path });
      const next = new Set(open);
      next.add(path);
      set((s) => ({
        expanded: { ...s.expanded, [path]: children },
        expandedOpen: next,
      }));
    } catch (e) {
      console.error("toggleFolder failed:", e);
    }
  },

  openFile: async (path) => {
    try {
      const content = await invoke<string>("read_file", { path });
      set({ selectedFile: path, selectedFileContent: content });
    } catch (e) {
      set({ selectedFile: path, selectedFileContent: `Error: ${e}` });
    }
  },

  closeFile: () => set({ selectedFile: null, selectedFileContent: null }),

  // ---------- Sessions ----------

  refreshSessions: async () => {
    const ws = get().workspace;
    if (!ws) {
      set({ sessions: [] });
      return;
    }
    try {
      const sessions = await invoke<Session[]>("list_sessions", { workspace: ws });
      set({ sessions });
    } catch (e) {
      console.error("refreshSessions failed:", e);
    }
  },

  newSession: async (opts) => {
    const ws = get().workspace;
    if (!ws) throw new Error("Open a folder first.");
    const mode = opts?.mode ?? get().mode;
    const title = opts?.title ?? "New chat";
    const session = await invoke<Session>("create_session", {
      workspace: ws,
      mode,
      title,
    });
    set((s) => ({
      sessions: [session, ...s.sessions.filter((x) => x.id !== session.id)],
      currentSessionId: session.id,
      messages: [],
      mode: session.mode,
    }));
    localStorage.setItem("agora_mode", session.mode);
    return session.id;
  },

  switchSession: async (id) => {
    try {
      const rows = await invoke<StoredMessageDto[]>("get_session_messages", { sessionId: id });
      const session = await invoke<Session | null>("get_session", { id });
      const messages = reconstructMessages(rows);
      set({
        currentSessionId: id,
        messages,
        mode: session?.mode ?? get().mode,
      });
      if (session) localStorage.setItem("agora_mode", session.mode);
    } catch (e) {
      console.error("switchSession failed:", e);
    }
  },

  deleteSession: async (id) => {
    await invoke("delete_session", { id });
    const isCurrent = get().currentSessionId === id;
    set((s) => ({
      sessions: s.sessions.filter((x) => x.id !== id),
      ...(isCurrent ? { currentSessionId: null, messages: [] } : {}),
    }));
  },

  renameSession: async (id, title) => {
    await invoke("rename_session", { id, title });
    set((s) => ({
      sessions: s.sessions.map((x) => (x.id === id ? { ...x, title } : x)),
    }));
  },

  // ---------- Changes ----------

  refreshChanges: async () => {
    try {
      const changes = await invoke<ChangeInfo[]>("get_changes");
      set({ changes });
    } catch (e) {
      console.error("refreshChanges failed:", e);
    }
  },

  runDiagnostics: async () => {
    if (!get().workspace) return;
    if (get().isRunningDiagnostics) return;
    set({ isRunningDiagnostics: true });
    try {
      const report = await invoke<DiagnosticsReport>("run_diagnostics");
      set({ diagnostics: report });
    } catch (e) {
      console.error("runDiagnostics failed:", e);
    } finally {
      set({ isRunningDiagnostics: false });
    }
  },

  refreshIndexStats: async () => {
    try {
      const stats = await invoke<IndexStats | null>("get_index_stats");
      set({ indexStats: stats });
    } catch (e) {
      console.error("refreshIndexStats failed:", e);
    }
  },

  reindexWorkspace: async () => {
    if (!get().workspace || get().isIndexing) return;
    set({ isIndexing: true });
    try {
      const stats = await invoke<IndexStats | null>("reindex_workspace");
      if (stats) set({ indexStats: stats });
    } catch (e) {
      console.error("reindexWorkspace failed:", e);
    } finally {
      set({ isIndexing: false });
    }
  },

  buildSemanticIndex: async () => {
    const { apiKey, workspace } = get();
    if (!workspace) return;
    if (!apiKey) {
      console.warn("cannot build semantic index without API key");
      return;
    }
    if (get().isEmbedding) return;
    set({ isEmbedding: true });
    try {
      // Drain the pending-embedding queue one batch at a time.
      for (let i = 0; i < 500; i++) {
        const stats = await invoke<IndexStats>("embed_pending", { apiKey });
        set({ indexStats: stats });
        if (
          stats.chunks_with_embedding >= stats.total_chunks ||
          stats.total_chunks === 0
        ) {
          break;
        }
      }
    } catch (e) {
      console.error("buildSemanticIndex failed:", e);
    } finally {
      set({ isEmbedding: false });
    }
  },

  setSidebarView: (v) => set({ sidebarView: v, sidebarCollapsed: false }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  openCommandPalette: () => set({ commandPaletteOpen: true }),
  closeCommandPalette: () => set({ commandPaletteOpen: false }),
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  openCodeSearch: () => set({ codeSearchOpen: true }),
  closeCodeSearch: () => set({ codeSearchOpen: false }),
  openOnboarding: () => set({ onboardingOpen: true }),
  closeOnboarding: () => {
    localStorage.setItem("agora_onboarded", "1");
    set({ onboardingOpen: false });
  },
  setOpenFilePath: (path) => set({ openFilePath: path }),
  setTheme: (t) => {
    localStorage.setItem("agora_theme", t);
    document.documentElement.setAttribute("data-theme", t);
    set({ theme: t });
  },
  requestFocusInput: () =>
    set((s) => ({ focusInputRequest: s.focusInputRequest + 1 })),

  loadChangeDetail: async (id) => {
    try {
      const detail = await invoke<ChangeDetail | null>("get_change_detail", { changeId: id });
      set({ activeChange: detail });
    } catch (e) {
      console.error("loadChangeDetail failed:", e);
    }
  },

  setActiveChange: (c) => set({ activeChange: c }),

  acceptChange: async (id) => {
    await invoke("apply_change", { changeId: id });
    await get().refreshChanges();
    if (get().activeChange?.id === id) set({ activeChange: null });
  },
  rejectChange: async (id) => {
    await invoke("revert_change", { changeId: id });
    await get().refreshChanges();
    await get().refreshWorkspace();
    if (get().activeChange?.id === id) set({ activeChange: null });
  },
  acceptAll: async () => {
    for (const c of get().changes) {
      await invoke("apply_change", { changeId: c.id });
    }
    await get().refreshChanges();
    set({ activeChange: null });
  },
  rejectAll: async () => {
    for (const c of get().changes) {
      await invoke("revert_change", { changeId: c.id });
    }
    await get().refreshChanges();
    await get().refreshWorkspace();
    set({ activeChange: null });
  },

  // ---------- Send message ----------

  sendMessage: async () => {
    const { input, apiKey, mode, attachedFiles } = get();
    const trimmed = input.trim();
    if (!apiKey || !trimmed) return;

    // Ensure a session exists before we send.
    let sessionId = get().currentSessionId;
    let isNewSession = false;
    if (!sessionId) {
      try {
        sessionId = await get().newSession({
          mode,
          title: derivedTitleFrom(trimmed),
        });
        isNewSession = true;
      } catch (e) {
        console.error("could not create session:", e);
        return;
      }
    }

    const optimisticUser: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
      attachedFiles: attachedFiles.length
        ? attachedFiles.map((f) => f.path)
        : undefined,
    };

    set((s) => ({
      messages: [...s.messages, optimisticUser],
      input: "",
      isLoading: true,
    }));

    try {
      await invoke<string>("send_message", {
        sessionId,
        // Clean user text — no inlined file content. The backend injects file
        // contents into the prompt for the model, but persists only this.
        message: trimmed,
        attachedFiles: attachedFiles.map((f) => ({
          path: f.path,
          content: f.content,
        })),
        apiKey,
        mode,
      });
      get().clearAttachedFiles();

      // If this was the first message in a new session and the user didn't
      // supply a custom title, auto-rename it to the user's first line.
      if (isNewSession) {
        const current = get().sessions.find((s) => s.id === sessionId);
        if (current && current.title === "New chat") {
          const title = derivedTitleFrom(trimmed);
          if (title !== "New chat") {
            await get().renameSession(sessionId!, title).catch(() => {});
          }
        }
      }
    } catch (error) {
      const errText = String(error);
      set((s) => ({
        messages: s.messages.map((m, i) =>
          // Mark the last assistant message as errored, else append a fake
          // assistant error bubble if there wasn't one yet.
          i === s.messages.length - 1 && m.role === "assistant"
            ? { ...m, isStreaming: false, error: errText }
            : m
        ),
      }));
    } finally {
      set({ isLoading: false });
      await Promise.all([
        get().refreshChanges(),
        get().refreshWorkspace(),
        get().refreshSessions(),
      ]);
    }
  },

  // ---------- Initialize ----------

  initialize: async () => {
    // Prevent double registration (React.StrictMode mounts effects twice in dev).
    if (initialized) return;
    initialized = true;

    // Apply persisted theme before first paint of any themed element.
    document.documentElement.setAttribute("data-theme", get().theme);

    // Event: workspace indexer progress.
    listen<IndexProgress>("index_progress", (event) => {
      const p = event.payload;
      set({
        indexProgress: p,
        isIndexing: p.phase === "walking" || p.phase === "chunking",
      });
      // Keep stats in sync so the sidebar badge updates.
      if (p.phase === "done" || p.phase === "embedding") {
        get()
          .refreshIndexStats()
          .catch(() => {});
      }
    });

    // Event: assistant bubble created (placeholder) — pre-create in UI.
    listen<AssistantMessageCreatedEvent>("assistant_message_created", (event) => {
      if (event.payload.session_id !== get().currentSessionId) return;
      set((s) => {
        if (s.messages.some((m) => m.id === event.payload.message_id)) return {};
        return {
          messages: [
            ...s.messages,
            {
              id: event.payload.message_id,
              role: "assistant",
              content: "",
              isStreaming: true,
              toolCalls: [],
            },
          ],
        };
      });
    });

    listen<StreamChunkEvent>("stream_chunk", (event) => {
      if (event.payload.session_id !== get().currentSessionId) return;
      set((s) => ({
        messages: s.messages.map((m) =>
          m.id === event.payload.message_id
            ? { ...m, content: m.content + event.payload.content }
            : m
        ),
      }));
    });

    listen<ToolCallEvent>("tool_call", (event) => {
      if (event.payload.session_id !== get().currentSessionId) return;
      const isSubagent = event.payload.name === "spawn_subagent";
      const subagentType = isSubagent
        ? ((event.payload.arguments?.type as string) === "general"
            ? "general"
            : "explore")
        : undefined;
      const tc: ToolCall = {
        id: event.payload.tool_call_id,
        name: event.payload.name,
        arguments: event.payload.arguments,
        isRunning: true,
        subagent: isSubagent
          ? { type: subagentType as SubagentType, text: "", tools: [] }
          : undefined,
      };
      set((s) => ({
        messages: s.messages.map((m) => {
          if (m.id !== event.payload.message_id) return m;
          const existing = m.toolCalls ?? [];
          // Skip if we've already appended this tool call (guards against
          // duplicate event delivery during dev HMR).
          if (existing.some((t) => t.id === tc.id)) return m;
          return { ...m, toolCalls: [...existing, tc] };
        }),
      }));
    });

    listen<ToolResultEvent>("tool_result", (event) => {
      if (event.payload.session_id !== get().currentSessionId) return;
      set((s) => ({
        messages: s.messages.map((m) => {
          if (m.id !== event.payload.message_id || !m.toolCalls) return m;
          return {
            ...m,
            toolCalls: m.toolCalls.map((tc) =>
              tc.id === event.payload.tool_call_id
                ? {
                    ...tc,
                    result: event.payload.result,
                    isError: event.payload.is_error,
                    isRunning: false,
                  }
                : tc
            ),
          };
        }),
      }));
    });

    listen<AssistantMessageFinalizedEvent>("assistant_message_finalized", (event) => {
      if (event.payload.session_id !== get().currentSessionId) return;
      set((s) => ({
        messages: s.messages.map((m) =>
          m.id === event.payload.message_id ? { ...m, isStreaming: false } : m
        ),
      }));
    });

    listen<SubagentActivityEvent>("subagent_activity", (event) => {
      if (event.payload.session_id !== get().currentSessionId) return;
      const { message_id, parent_tool_call_id, activity } = event.payload;

      set((s) => ({
        messages: s.messages.map((m) => {
          if (m.id !== message_id || !m.toolCalls) return m;
          return {
            ...m,
            toolCalls: m.toolCalls.map((tc) => {
              if (tc.id !== parent_tool_call_id || !tc.subagent) return tc;
              const sub = tc.subagent;
              let next: SubagentState = sub;
              if (activity.kind === "text_delta") {
                next = { ...sub, text: sub.text + activity.text };
              } else if (activity.kind === "tool_call") {
                if (sub.tools.some((t) => t.id === activity.tool_call_id)) return tc;
                const entry: SubagentToolEntry = {
                  id: activity.tool_call_id,
                  name: activity.name,
                  arguments: activity.arguments,
                  isRunning: true,
                };
                next = { ...sub, tools: [...sub.tools, entry] };
              } else if (activity.kind === "tool_result") {
                next = {
                  ...sub,
                  tools: sub.tools.map((t) =>
                    t.id === activity.tool_call_id
                      ? {
                          ...t,
                          result: activity.result,
                          isError: activity.is_error,
                          isRunning: false,
                        }
                      : t
                  ),
                };
              }
              return { ...tc, subagent: next };
            }),
          };
        }),
      }));
    });

    // Load any previously selected workspace and its sessions.
    try {
      const ws = await invoke<string | null>("get_workspace");
      if (ws) {
        set({ workspace: ws });
        await get().refreshWorkspace();
        await get().refreshChanges();
        await get().refreshSessions();
        await get().refreshIndexStats();
        const sessions = get().sessions;
        if (sessions.length > 0) {
          await get().switchSession(sessions[0].id);
        }
      }
    } catch (e) {
      console.error("initialize failed:", e);
    }
  },
}));
