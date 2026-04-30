# AgoraAI — Application Design Document

> **Status:** UI/UX prototype complete (Next.js). Next phase: Tauri + React Vite desktop app.
> **Last updated:** Sprint 4 — added 5-mode system, AgentStatusBar, CommandPalette (⌘K), GlobalSearch (⌘P), SkillMarketplace, conversation forking, Compact Conversation animation, and 6-theme system.

---

## 1. Product Vision

AgoraAI is a **desktop AI coding agent** that replaces traditional IDE copilots with a fully agentic, plan-first workflow. Instead of inline tab-completion, the user describes a feature, the agent clarifies ambiguities, drafts a step-by-step plan for the user to approve, then executes it with full transparency — streaming every tool call, file diff, and terminal output in real time.

**Core promise:** The user always knows what the agent is doing and can intervene at any step.

---

## 2. Tech Stack

### Current (UI/UX prototype)
| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router, `src/app/page.tsx`) |
| Language | TypeScript |
| Styling | TailwindCSS v4 |
| Component lib | shadcn/ui (Radix primitives) |
| Animation | Framer Motion |
| Icons | Lucide React |
| State | React `useState`/`useCallback` — no external store |
| Simulation | Custom async-generator `SimulationEngine` (no real AI calls) |

### Target (Desktop app)
| Layer | Technology |
|---|---|
| Shell | Tauri v2 |
| Frontend | React 18 + Vite |
| Styling | TailwindCSS v4 (same config) |
| Components | Copied from this prototype |
| AI backend | Tauri Rust sidecar → streams to frontend via `invoke`/`emit` |
| IPC pattern | Tauri events replace the `SimulationEngine` entirely |
| File system | Tauri `fs` plugin for real workspace reads/writes |
| Terminal | Tauri `shell` plugin for command execution |

> **Migration note:** All components in `src/components/agora/` are framework-agnostic React. They can be dropped into the Vite project after replacing Next.js-specific imports (`next/image`, etc.) with plain equivalents.

---

## 3. Architecture Overview

```
User Input (PromptComposer)
        │
        ▼
page.tsx — orchestrates all state
        │
        ├─► SimulationEngine (scenarios.ts → simulator.ts)
        │        Emits: start_message, stream_text, add_tool_call,
        │               update_tool_call, end_message,
        │               add_todo_snapshot_message, set_todos,
        │               patch_plan_step, open_build_summary, toast …
        │
        ├─► ChatTimeline.tsx — renders the message list
        │        └─► ChatMessageComponent (ChatMessage.tsx)
        │                 ├─► AssistantSegmentStream
        │                 │       Segments: text | tool | todo-snapshot
        │                 ├─► InlineToolCall (expandable card)
        │                 ├─► TodoListCard
        │                 ├─► PlanReferenceCard
        │                 ├─► BuildSummaryCard
        │                 └─► ClarificationPointer/Summary
        │
        ├─► Sidebar.tsx — project & session management
        ├─► TodosBar.tsx — persistent live todo strip
        ├─► PromptComposer.tsx — @ files, / commands, image attach
        ├─► PlanViewer.tsx — step-by-step plan panel
        ├─► ChangelogPanel.tsx — file diff accept/reject panel
        └─► SettingsOverlay.tsx — provider + model config
```

### Key design patterns

**Single-bubble agentic response** — All output from one user message (narration, tool calls, todo snapshots) belongs to ONE `ChatMessage`. Segments (`text | tool | todo-snapshot`) are appended in order so the bubble grows naturally like a live terminal.

**MessageSegment** — The ordered interleaving mechanism:
```ts
type MessageSegment =
  | { kind: 'text'; text: string }
  | { kind: 'tool'; toolCallId: string }
  | { kind: 'todo-snapshot'; todos: TodoItem[]; title: string };
```

**SimulationEngine** — Async generators yield `SimEvent` objects with `{ kind, ...payload }`. The engine dispatches each event into React state callbacks provided by `page.tsx`. In Tauri, this is replaced by Tauri event listeners (`listen('agent:event', …)`).

---

## 4. Application Flow

### 4.1 First Launch / Onboarding
1. User opens the app. `OnboardingFlow.tsx` displays if no project exists.
2. User selects or creates a project directory.
3. Agent indexes the workspace (`IndexingStatusPill` shows progress).
4. Main chat view opens with the empty-state welcome screen.

### 4.2 Normal Conversation Loop

```
User types prompt
    → PromptComposer fires onSend
    → page.tsx adds a user ChatMessage
    → SimulationEngine selects scenario based on context:
          - No plan yet + no clarification answered → introClarifyScenario
          - Clarification answered, no plan         → planGenerateScenario
          - Plan exists, build not started          → buildExecuteScenario
          - Otherwise                               → genericResponseScenario
    → Scenario runs as async generator, yielding SimEvents
    → Engine dispatches events → React state updates
    → ChatTimeline re-renders incrementally
```

### 4.3 Clarification Phase
- Agent asks up to 3 targeted questions (multi-select, single-select, free-text).
- Questions render as a `ClarificationPointer` card inside the agent bubble.
- Answers appear in `PromptComposer` as answer chips; submitting fires `onSubmitClarification`.
- The bubble updates to show a `ClarificationSummary` (resolved state).

### 4.4 Planning Phase
- Agent streams narration text while reading files (tool calls appear inline).
- On completion, emits `open_plan` → `PlanViewer` slides in from the right panel.
- Plan has numbered steps; each step has title, description, status (`pending/in-progress/completed`), and optional file list.
- User reviews; clicks "Approve & Build" to advance.

### 4.5 Build / Execution Phase
- Agent streams ONE long assistant bubble containing:
  1. Opening narration
  2. `todo-snapshot` segment ("Todos created" — all pending)
  3. Per-step narration + tool calls (read, edit, create, run_command)
  4. Inline command approval UI if command is not whitelisted
  5. Closing narration + `buildSummaryRef` card
  6. `todo-snapshot` segment ("All todos completed" — all checked)
- `TodosBar` (above the composer) shows live todo status throughout.
- `ChangelogPanel` accumulates file diffs; user accepts/rejects each file.

### 4.6 Build Summary Review
- `BuildSummaryCard` inside the agent bubble has "View Summary" button.
- Opens `FlowReport.tsx` overlay (build stats, files changed, next steps).

### 4.7 Session & Project Management
- Left `Sidebar` lists projects → sessions (collapsible tree).
- Hover a session → pencil (rename inline) and trash (delete with `AlertDialog` confirm).
- "New Session" always creates a fresh chat; old sessions are preserved.

---

## 5. User Stories

### Agent Interaction
| ID | As a user, I want to… | Acceptance Criteria |
|---|---|---|
| US-01 | Type a feature request and have the AI ask me clarifying questions | Clarification card appears in agent bubble; questions are multi-select capable |
| US-02 | Review a step-by-step plan before any code is touched | Plan panel opens; I can read each step and its files before approving |
| US-03 | See every file the agent reads, edits, or creates in real time | InlineToolCall cards appear inline in the streaming bubble as they happen |
| US-04 | Expand a tool call to see the full terminal output or diff | Clicking the card expands terminal/diff inside the same card boundary |
| US-05 | Approve or deny a terminal command before it runs | Command approval UI appears inside the tool call card with Allow/Always Allow/Deny |
| US-06 | Accept or reject each file change individually | ChangelogPanel lists all diffs; inline accept/reject per file |
| US-07 | See the todo list progress live as the agent works | TodosBar shows current/pending/completed; "Todos created" and "All todos completed" cards appear inline in the same bubble |
| US-08 | All agent output for one task is in a single response bubble | One avatar + one bubble for the entire agentic run; no separate headers |

### Scroll & Navigation
| ID | As a user, I want to… | Acceptance Criteria |
|---|---|---|
| US-09 | Scroll up to review previous output while agent is still running | Scroll tracking detects user scroll; auto-scroll pauses |
| US-10 | Click "Jump to latest" to return to the bottom without the button getting stuck | Button triggers smooth scroll via `scrollRef.scrollTo`; `forcedScrollRef` prevents mid-animation flicker |

### Session Management
| ID | As a user, I want to… | Acceptance Criteria |
|---|---|---|
| US-11 | Rename a session by clicking a pencil icon on hover | Inline input appears; Enter or blur commits; Escape cancels |
| US-12 | Delete a session with a confirmation dialog | Trash icon on hover → AlertDialog with "Delete" (red) / "Cancel" |
| US-13 | Start a new session without losing previous chat history | "New Session" button in sidebar; sessions persist until deleted |

### Settings & Configuration
| ID | As a user, I want to… | Acceptance Criteria |
|---|---|---|
| US-14 | Choose my AI provider (OpenAI, Anthropic, Ollama, etc.) | Settings overlay lists providers; model selector per provider |
| US-15 | Set API keys securely | Keys stored in Tauri secure storage (keychain), never in plaintext |
| US-16 | Configure which terminal commands are auto-approved | Allowlist editor in settings; commands matching patterns run without confirmation |
| US-17 | Switch agent mode (Build/Plan/Explain/Review/Debug) | Mode dropdown in composer; Cmd+K palette; badge in tab bar updates |
| US-18 | See agent activity at a glance while it runs | AgentStatusBar strip above composer: pulsing dot, step N/M, current todo name, Cancel button |
| US-19 | Open a command palette to navigate the app | Cmd+K → CommandPalette overlay; fuzzy search across all commands and modes |
| US-20 | Search past sessions and messages | Cmd+P → GlobalSearch overlay; sessions and messages searchable; click to navigate |
| US-21 | Browse and install community skills | "Skills" button in tab bar → SkillMarketplace; install with one click, uninstall anytime |
| US-22 | Fork a session from any AI message | GitBranch icon on assistant message hover → new session with messages up to that point |
| US-23 | Preview a file when typing @ in the composer | FilePicker shows a preview panel with file name, path, and mock content on hover |
| US-24 | Compact the conversation to free context | "Compact Conversation" button in context popover → animated compaction, older messages summarized |
| US-25 | Switch app theme | Settings → General → 6 themes: Moonlight, Light, Monokai, Nord, Dracula, Solarized Dark |

---

## 6. Component Catalogue

| Component | File | Purpose |
|---|---|---|
| `AgentStatusBar` | `AgentStatusBar.tsx` | Animated activity strip (step N/M, current todo, cancel) above composer |
| `CommandPalette` | `CommandPalette.tsx` | Cmd+K overlay — searchable list of all commands and navigation actions |
| `GlobalSearch` | `GlobalSearch.tsx` | Cmd+P search across all sessions and current messages |
| `SkillMarketplace` | `SkillMarketplace.tsx` | Full-screen skill browser — install/uninstall community and core skills |
| `ChatTimeline` | `ChatTimeline.tsx` | Scrollable message list; auto-scroll; jump chip |
| `ChatMessageComponent` | `ChatMessage.tsx` | Renders user/assistant bubbles; routes to sub-renderers |
| `AssistantSegmentStream` | `ChatMessage.tsx` | Renders ordered segments (text, tool, todo-snapshot) |
| `InlineToolCall` | `ChatMessage.tsx` | Expandable card for a single tool call; terminal + diff inside |
| `TodoListCard` | `ChatMessage.tsx` | Snapshot of todo items at a point in time |
| `DiffPreview` | `DiffPreview.tsx` | Syntax-highlighted line diff viewer |
| `Sidebar` | `Sidebar.tsx` | Project/session tree with hover edit/delete |
| `TodosBar` | `TodosBar.tsx` | Persistent todo strip above composer |
| `PromptComposer` | `PromptComposer.tsx` | Input area with @ file picker, / commands, image attach |
| `PlanViewer` | `PlanViewer.tsx` | Step-by-step plan with approve/edit flow |
| `ChangelogPanel` | `ChangelogPanel.tsx` | File change list with per-file accept/reject |
| `SettingsOverlay` | `SettingsOverlay.tsx` | Provider/model config |
| `FlowReport` | `FlowReport.tsx` | Post-build summary overlay |
| `ContextBreakdownPopover` | `ContextBreakdownPopover.tsx` | Token usage breakdown |
| `TitleBar` | `TitleBar.tsx` | App chrome: tabs + context pill + window controls |

---

## 7. Data Model (Key Types)

```ts
// A single chat message (user or assistant)
interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;             // legacy plain text (used when segments absent)
  timestamp: string;
  segments?: MessageSegment[]; // ordered interleaved content
  toolCalls?: ToolCall[];
  isStreaming?: boolean;
  planRef?: PlanReference;
  buildSummaryRef?: BuildSummaryReference;
  clarificationQuestions?: ClarificationQuestion[];
  clarificationSubmitted?: boolean;
  todoSnapshot?: TodoItem[];   // legacy — kept for backward compat
  attachedFiles?: WorkspaceFile[];
  attachedImages?: AttachedImage[];
}

// Ordered content within an assistant bubble
type MessageSegment =
  | { kind: 'text'; text: string }
  | { kind: 'tool'; toolCallId: string }
  | { kind: 'todo-snapshot'; todos: TodoItem[]; title: string };

// A single todo item
interface TodoItem {
  id: string;
  text: string;
  status: 'pending' | 'current' | 'completed';
}

// A tool the agent invoked
interface ToolCall {
  id: string;
  type: 'read_file' | 'write_file' | 'create_file' | 'edit_file' | 'run_command' | 'search_files' | 'delete_file';
  status: 'running' | 'completed' | 'failed' | 'pending-approval';
  target: string;
  diff?: ToolCallDiff;
  stdout?: string;
  duration?: number;
  requiresApproval?: boolean;
  isWhitelisted?: boolean;
  accepted?: boolean | null;
  runningSince?: number;
}
```

---

## 8. Simulation Engine (Prototype Only)

The prototype uses a scripted simulation instead of a real AI backend. The engine lives in `src/lib/simulator.ts` and `src/lib/scenarios.ts`.

### Event types
| Event | Effect |
|---|---|
| `start_message` | Creates a new ChatMessage in state |
| `stream_text` | Appends characters to the last text segment |
| `add_tool_call` | Appends a `tool` segment + adds to `toolCalls[]` |
| `update_tool_call` | Patches a ToolCall by id (status, duration, diff, stdout) |
| `add_todo_snapshot_message` | Appends a `todo-snapshot` segment to the target message |
| `end_message` | Sets `isStreaming: false` on the target message |
| `set_todos` | Updates the global todo list (drives TodosBar) |
| `patch_plan_step` | Updates a plan step's status |
| `open_build_summary` | Triggers the build summary panel |
| `set_changelog` | Populates ChangelogPanel with file diffs |
| `toast` | Fires a shadcn toast notification |
| `clarify` | Attaches clarification questions to a message |
| `await_approval` | Pauses execution until user approves/denies a command |

### Scenarios
| Scenario | Trigger | Description |
|---|---|---|
| `introClarifyScenario` | First message, no context | AI asks up to 3 clarification questions |
| `planGenerateScenario` | After clarification answered | AI reads files, drafts plan, opens it |
| `buildExecuteScenario` | After plan approved | AI executes all todos in one long bubble |
| `genericResponseScenario` | All other cases | Short conversational reply |

---

## 9. Tauri Migration Guide

When moving from Next.js prototype → Tauri + React Vite:

### Step-by-step
1. **Scaffold** a new Tauri v2 project with the React + Vite template:
   ```bash
   npm create tauri-app@latest agora-desktop -- --template react-ts
   ```

2. **Copy components** from `src/components/agora/` → `src/components/agora/` in the new project. No changes needed unless they import `next/*`.

3. **Copy types** from `src/lib/types.ts` → verbatim.

4. **Replace SimulationEngine** with Tauri event listeners:
   ```ts
   // In place of: simEngine.run(scenario)
   await invoke('agent_run', { prompt, sessionId });
   // Then listen for events:
   const unlisten = await listen<SimEvent>('agent:event', ({ payload }) => {
     dispatch(payload); // same dispatch logic as simulator.ts
   });
   ```

5. **File system** — replace mock workspace files with `@tauri-apps/plugin-fs`:
   ```ts
   import { readDir, readTextFile } from '@tauri-apps/plugin-fs';
   ```

6. **Terminal** — replace mock stdout with `@tauri-apps/plugin-shell`:
   ```ts
   const child = await Command.create('run-npm', ['install', ...args]).spawn();
   child.stdout.on('data', (line) => appendStdout(toolCallId, line));
   ```

7. **Settings / API keys** — use `@tauri-apps/plugin-store` for settings and `@tauri-apps/plugin-stronghold` or OS keychain for secrets.

8. **Window chrome** — enable `decorations: false` in `tauri.conf.json` and keep `TitleBar.tsx` for custom window controls (already implemented).

9. **Routing** — remove Next.js App Router. Use React Router v6 or TanStack Router:
   - `/` → main chat view (current `page.tsx`)
   - `/settings` → settings overlay (or keep as modal)
   - `/onboarding` → `OnboardingFlow.tsx`

### What does NOT need to change
- All `src/components/agora/*.tsx` component files
- `src/lib/types.ts`
- TailwindCSS config + `globals.css`
- shadcn/ui component files under `src/components/ui/`
- Framer Motion animations

---

## 10. Design Tokens & Visual Language

| Token | Value | Usage |
|---|---|---|
| Brand green | `emerald-400 / emerald-500` | Active states, CTAs, progress |
| Background | `background` (CSS var) | App shell, panels |
| Card | `card` (CSS var) | Elevated surfaces |
| Border | `border` (CSS var) | Dividers, card edges |
| Muted | `muted-foreground` | Secondary text, timestamps |
| Danger | `red-400 / red-500` | Errors, delete actions |
| Warning | `amber-400` | Pending approval, warnings |
| Code font | `font-mono` | File paths, tool targets, stdout |
| Base font | 16px (`html { font-size: 16px }`) | Root |
| Readable text | `text-sm` (14px) min for any label | Enforced app-wide |

### Spacing rhythm
- Cards: `rounded-xl`, `py-2.5 px-3.5`
- Sections: `space-y-6` (message list), `space-y-1.5` (tool call group)
- Avatars: `w-8 h-8`
- Icons: `w-4 h-4` (inline), `w-3.5 h-3.5` (compact)

---

## 11. Known Limitations (Prototype)

| # | Limitation | Fix in Tauri |
|---|---|---|
| L-01 | No real AI — all responses are scripted | Replace `SimulationEngine` with Tauri Rust backend calling real LLM APIs |
| L-02 | No real file system access | Tauri `fs` plugin |
| L-03 | No real terminal execution | Tauri `shell` plugin |
| L-04 | Sessions reset on page refresh | Tauri `store` plugin for persistence |
| L-05 | Settings not persisted | Tauri `store` plugin |
| L-06 | Single hardcoded scenario per message count | Route to scenario based on real agent state machine |
| L-07 | No multi-window support | Tauri `window` API |

---

## 12. Out of Scope (v1)

- Collaborative / multiplayer editing
- Cloud sync of sessions
- Plugin marketplace
- Mobile / web version
- Git integration (beyond showing diffs)
- Voice input / TTS output
- Skill marketplace backend (real community API; current implementation uses static mock data)
- Multi-window / split-view sessions
- Git integration (beyond diff display)
- Real-time collaboration / multiplayer
- Skill marketplace backend (currently mock data; real marketplace requires API)
- Multi-window / split-view sessions

---

*Document maintained alongside `src/`. Update when adding new components, flows, or data types.*
