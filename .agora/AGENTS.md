# AGENTS.md — AI Agent Guidance for AgoraAI

## Project Overview

AgoraAI is a desktop AI coding agent built with **Tauri v2** (Rust backend) + **React 19** (TypeScript frontend). It provides a Cursor-style agentic loop with multi-provider LLM support, tool execution, plan-review-build workflows, and a rich chat interface with streaming, diff previews, and change tracking.

## Architecture

```
┌──────────────────────────────────────────────┐
│                  Tauri v2                     │
│  ┌────────────────────────────────────────┐  │
│  │         Rust Backend (src-tauri/)       │  │
│  │  • LLM provider orchestration          │  │
│  │  • Tool system (read/write/exec/search)│  │
│  │  • SQLite session persistence          │  │
│  │  • File system access                  │  │
│  │  • Shell command execution             │  │
│  │  • Event streaming (Tauri events)      │  │
│  └────────────────────────────────────────┘  │
│                      ↕ IPC (invoke / events)  │
│  ┌────────────────────────────────────────┐  │
│  │       React Frontend (src/)            │  │
│  │  • Zustand stores (state)              │  │
│  │  • Services layer (IPC abstraction)    │  │
│  │  • shadcn/ui + TailwindCSS v4          │  │
│  │  • Framer Motion (animations)          │  │
│  │  • Monaco Editor (code views)          │  │
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

## Directory Structure

```
src/
├── components/
│   ├── shared/          # Reusable layout & utility components
│   │   ├── AppLayout.tsx       # Three-column resizable shell
│   │   ├── ConfirmationModal.tsx
│   │   ├── DiffPreview.tsx
│   │   └── index.ts            # Barrel exports
│   └── ui/              # shadcn/ui primitives
├── pages/
│   ├── ChatPage.tsx     # Main chat interface
│   ├── SettingsPage.tsx # Settings overlay
│   └── OnboardingPage.tsx
├── providers/
│   ├── AppProviders.tsx # QueryClient + Theme + Toast
│   └── ThemeProvider.tsx
├── stores/
│   ├── chat-store.ts    # Messages, streaming, approvals
│   ├── session-store.ts # Projects, sessions, workspace
│   ├── plan-store.ts    # Plan steps and comments
│   ├── ui-store.ts      # Sidebar, panels, tabs, overlays
│   ├── settings-store.ts# Providers, MCP, agents, skills
│   └── todo-store.ts    # Todo items tracking
├── services/
│   ├── agent-service.ts # LLM agent IPC + event listeners
│   ├── fs-service.ts    # File system operations
│   ├── shell-service.ts # Shell command execution
│   ├── store-service.ts # Persistent storage
│   └── simulation-service.ts # Dev/simulation mode
├── hooks/
│   ├── use-tauri.ts
│   ├── use-keyboard-shortcuts.ts
│   ├── use-mobile.ts
│   └── use-toast.ts
├── lib/
│   ├── utils.ts         # cn(), formatDuration(), etc.
│   ├── motion.ts        # Framer Motion variants
│   ├── shortcuts.ts     # Shortcut definitions
│   ├── mock-data.ts     # Development mock data
│   └── scenarios.ts     # Simulation scenarios
├── types/
│   ├── chat.ts          # Core domain types
│   ├── plan.ts          # Plan-specific types
│   ├── project.ts       # Project/workspace types
│   ├── settings.ts      # Settings types
│   ├── common.ts        # Generic utility types
│   └── index.ts         # Barrel re-exports
├── styles/
│   └── globals.css      # TailwindCSS v4 + theme variables
├── App.tsx              # Root component
└── main.tsx             # Entry point

src-tauri/
├── src/
│   ├── main.rs          # Tauri entry point
│   ├── lib.rs           # Command handlers
│   ├── agent/           # LLM agent loop
│   ├── tools/           # Tool implementations
│   ├── llm/             # LLM provider clients
│   ├── db/              # SQLite persistence
│   └── events.rs        # Event definitions
├── Cargo.toml
└── tauri.conf.json
```

## Key Patterns

### Services Layer
All backend communication goes through service modules in `src/services/`. Each service:
- Exposes a clean TypeScript interface
- Uses dynamic `import('@tauri-apps/api')` for IPC
- Has a simulation fallback for browser development
- Returns typed results

### IPC Communication
- **Invoke**: Frontend → Backend (request/response via `invoke()`)
- **Events**: Backend → Frontend (streaming via `listen()`)

```typescript
// Invoke example (request/response)
const result = await invoke<string>('send_message', { sessionId, message, mode });

// Event example (streaming)
const unlisten = await listen<StreamChunkEvent>('stream_chunk', (e) => handler(e.payload));
```

### Event-Driven Streaming
The agent loop streams results via Tauri events:
1. `assistant_message_created` — new assistant message ID
2. `stream_chunk` — text deltas
3. `tool_call` — tool invocation started
4. `tool_result` — tool completed/failed
5. `command_approval_needed` — waiting for user approval
6. `subagent_activity` — multi-agent events
7. `assistant_message_finalized` — message complete

### Zustand Stores
All state is managed through Zustand stores with clear separation:
- **chat-store**: Messages, streaming, tool calls, approvals
- **session-store**: Projects, sessions, workspace, mode
- **plan-store**: Plan steps, comments, execution state
- **ui-store**: UI state (sidebar, panels, overlays, tabs, theme)
- **settings-store**: Providers, MCP, agents, skills, review policy
- **todo-store**: Todo item tracking

### Theme System
30 built-in themes with CSS custom properties. Theme class is applied to `<html>`:
```
<html class="dark theme-moonlight">
```
Each theme defines `--bg`, `--fg`, `--muted`, `--accent`, `--border`, etc.

## Rust Coding Conventions

- Use `thiserror` for error types, `anyhow` for application errors
- All Tauri commands return `Result<T, String>` or custom error types
- Use `tauri::Emitter` for streaming events
- Database operations use `rusqlite` with prepared statements
- Async operations use `tokio` runtime
- Tool implementations follow a trait-based pattern:

```rust
#[async_trait]
pub trait Tool: Send + Sync {
    fn name(&self) -> &str;
    fn description(&self) -> &str;
    async fn execute(&self, args: serde_json::Value) -> Result<ToolResult, ToolError>;
}
```

## React Coding Conventions

- Functional components only, no class components
- Use TypeScript strict mode
- Stores: Zustand with separate state/actions interfaces
- Styling: TailwindCSS utility classes via `cn()` helper
- Animations: Framer Motion with shared variants from `@/lib/motion`
- UI components: shadcn/ui primitives from `@/components/ui/`
- Import alias: `@/` maps to `src/`
- Barrel exports via `index.ts` files
- React Query for server state (async data fetching)

## Tool System

Tools are the primary mechanism for the AI agent to interact with the codebase:

| Tool | Description | Approval Required |
|------|-------------|-------------------|
| `read_file` | Read file contents | No |
| `write_file` | Write/overwrite a file | Yes |
| `create_file` | Create a new file | Yes |
| `edit_file` | Edit file with diff | Yes |
| `delete_file` | Delete a file | Yes |
| `run_command` | Execute shell command | Depends on allowlist |
| `search_files` | Search codebase | No |
| `list_files` | List directory contents | No |
| `web_search` | Search the web | No |
| `spawn_agent` | Create a sub-agent | No |

## Event Protocol

All events follow this structure:
```typescript
{
  session_id: string;    // Which session this belongs to
  message_id: string;    // Which message this relates to
  // ... event-specific fields
}
```

The frontend listens for events using the agent-service listener helpers and dispatches updates to the appropriate Zustand stores.
