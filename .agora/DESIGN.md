# DESIGN.md — System Design Document for AgoraAI

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         AgoraAI Desktop App                         │
│                                                                     │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                     React 19 Frontend                         │  │
│  │                                                               │  │
│  │  ┌─────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │  │
│  │  │ Sidebar │  │ ChatArea │  │ RightPanel│  │  Overlays    │  │  │
│  │  │         │  │          │  │(Changelog)│  │ (Settings,   │  │  │
│  │  │ Projects│  │ Messages │  │           │  │  CmdPalette, │  │  │
│  │  │ Sessions│  │ ToolCalls│  │ FileDiffs │  │  Search,     │  │  │
│  │  │ Mode    │  │ Plans    │  │ Accept/   │  │  Shortcuts)  │  │  │
│  │  │ Context │  │ Todos    │  │ Reject    │  │              │  │  │
│  │  └─────────┘  └──────────┘  └──────────┘  └──────────────┘  │  │
│  │                                                               │  │
│  │  ┌──────────────────────────────────────────────────────────┐  │  │
│  │  │                  Zustand Stores                          │  │  │
│  │  │  chat │ session │ plan │ ui │ settings │ todo           │  │  │
│  │  └──────────────────────────────────────────────────────────┘  │  │
│  │                                                               │  │
│  │  ┌──────────────────────────────────────────────────────────┐  │  │
│  │  │                  Services Layer                          │  │  │
│  │  │  agent-service │ fs-service │ shell-service │ store-svc │  │  │
│  │  └──────────────────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                              ↕                                      │
│                    IPC (invoke / events)                             │
│                              ↕                                      │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                     Rust Backend (Tauri v2)                   │  │
│  │                                                               │  │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌─────────────┐  │  │
│  │  │  Agent   │  │   LLM    │  │   Tools  │  │  Database   │  │  │
│  │  │  Loop    │  │ Clients  │  │  System  │  │  (SQLite)   │  │  │
│  │  │          │  │          │  │          │  │             │  │  │
│  │  │ - Plan   │  │ - OpenAI │  │ - Read   │  │ - Sessions  │  │  │
│  │  │ - Build  │  │ - Anthr. │  │ - Write  │  │ - Messages  │  │  │
│  │  │ - Review │  │ - Google │  │ - Edit   │  │ - ToolCalls │  │  │
│  │  │ - Debug  │  │ - Custom │  │ - Search │  │ - Plans     │  │  │
│  │  │          │  │          │  │ - Shell  │  │ - Settings  │  │  │
│  │  └──────────┘  └──────────┘  └──────────┘  └─────────────┘  │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
```

## Data Flow

```
User Input → PromptComposer → agent-service.sendMessage()
                                    ↓
                              Rust Backend (invoke)
                                    ↓
                              Agent Loop
                              ├── LLM Request (streaming)
                              ├── Tool Calls
                              │   ├── read_file → fs-service
                              │   ├── write_file → fs-service
                              │   ├── run_command → shell-service
                              │   └── search_files → fs-service
                              └── Events → Tauri Emitter
                                    ↓
                              Frontend Listeners
                              ├── stream_chunk → chat-store.appendText()
                              ├── tool_call → chat-store.addToolCall()
                              ├── tool_result → chat-store.updateToolCall()
                              ├── command_approval_needed → ConfirmationModal
                              ├── assistant_message_finalized → chat-store.stopStreaming()
                              └── subagent_activity → chat-store (multi-agent)
```

## State Management (Zustand Stores)

### chat-store
| Field | Type | Description |
|-------|------|-------------|
| messages | ChatMessage[] | All chat messages in current session |
| isStreaming | boolean | Whether an AI response is streaming |
| activeMessageId | string\|null | Currently streaming message ID |
| expandedDiffs | Set\<string\> | Tool call IDs with expanded diffs |
| pendingApprovals | Map\<string, decision\> | Approval decisions per tool call |

### session-store
| Field | Type | Description |
|-------|------|-------------|
| projects | Project[] | User's projects |
| sessions | Session[] | Chat sessions |
| activeSessionId | string\|null | Current session |
| workspace | string\|null | Current workspace path |
| workspaceTree | WorkspaceFile[] | File tree |
| mode | Mode | Current agent mode |
| contextUsed | number | Token usage |

### ui-store
| Field | Type | Description |
|-------|------|-------------|
| sidebarCollapsed | boolean | Sidebar visibility |
| rightPanelOpen | boolean | Right panel state |
| showChangelog | boolean | Changelog panel |
| showSettings | boolean | Settings overlay |
| showCommandPalette | boolean | Command palette |
| showGlobalSearch | boolean | Search overlay |
| showShortcuts | boolean | Shortcuts overlay |
| showOnboarding | boolean | Onboarding wizard |
| tabs | TabItem[] | Open tabs |
| activeTabId | string | Active tab |
| theme | string | Current theme ID |

### settings-store
| Field | Type | Description |
|-------|------|-------------|
| providers | Provider[] | LLM providers |
| mcpServers | MCPServer[] | MCP server connections |
| agents | AgentSkill[] | Agent definitions |
| skills | AgentSkill[] | Skill definitions |
| reviewPolicy | ReviewPolicy | auto / manual |
| autoRunEnabled | boolean | Auto-approve whitelisted |
| commandAllowlist | string[] | Safe commands |
| activeModel | string | Current model |
| thinkingLevel | ThinkingLevel | low / medium / high |

### plan-store
| Field | Type | Description |
|-------|------|-------------|
| plan | Plan\|null | Current plan |
| planSteps | PlanStep[] | Plan steps |
| planComments | PlanComment[] | Step comments |
| isPlanUpdating | boolean | Plan being updated |

### todo-store
| Field | Type | Description |
|-------|------|-------------|
| todos | TodoItem[] | Todo items |

## Theme System

Each theme is defined by a `ThemeId` and applied via CSS classes:

```html
<html class="dark theme-moonlight">
```

CSS custom properties per theme:
```css
.theme-moonlight {
  --bg: #1a1b27;
  --fg: #e8e8f0;
  --muted: #6b7280;
  --accent: #10b981;
  --border: #2d2f3e;
  --card: #22233a;
  /* ... more tokens */
}
```

30 themes available, each with `isDark` flag for dark/light mode toggling.

## Component Hierarchy

```
App
├── AppProviders
│   ├── QueryClientProvider
│   ├── ThemeProvider
│   └── Toaster
│
└── AppInner
    ├── OnboardingPage (conditional)
    │   └── Wizard steps
    │
    ├── ChatPage (default)
    │   └── AppLayout
    │       ├── Sidebar
    │       │   ├── ProjectList
    │       │   ├── SessionList
    │       │   ├── ModeSelector
    │       │   └── ContextMeter
    │       ├── Center
    │       │   ├── TabBar
    │       │   ├── ChatTimeline
    │       │   │   └── MessageBubble (per message)
    │       │   │       ├── TextSegment
    │       │   │       ├── ToolCallCard
    │       │   │       │   ├── DiffPreview
    │       │   │       │   └── TerminalOutput
    │       │   │       ├── ThinkingBlock
    │       │   │       ├── TodoSnapshot
    │       │   │       ├── ClarificationForm
    │       │   │       └── AgentCard
    │       │   └── PromptComposer
    │       └── RightPanel (Changelog)
    │           ├── FileChangeList
    │           └── DiffPreview
    │
    ├── SettingsPage (overlay)
    ├── CommandPalette (overlay)
    ├── GlobalSearch (overlay)
    ├── ShortcutsOverlay (overlay)
    └── ConfirmationModal (overlay)
```

## Tauri Event Protocol

### Frontend → Backend (invoke)
| Command | Parameters | Returns |
|---------|-----------|---------|
| `send_message` | sessionId, message, attachedFiles, mode, apiKey | messageId |
| `abort_session` | sessionId | void |
| `get_session_messages` | sessionId | ChatMessage[] |
| `spawn_subagent` | sessionId, type, task, parentToolCallId | subagentId |

### Backend → Frontend (events)
| Event | Payload | Description |
|-------|---------|-------------|
| `assistant_message_created` | session_id, message_id | New AI message started |
| `stream_chunk` | session_id, message_id, content | Text delta |
| `tool_call` | session_id, message_id, tool_call_id, name, arguments | Tool invoked |
| `tool_result` | session_id, message_id, tool_call_id, name, result, is_error | Tool completed |
| `command_approval_needed` | session_id, message_id, tool_call_id, command | Need user approval |
| `subagent_activity` | session_id, message_id, parent_tool_call_id, subagent_type, activity | Sub-agent update |
| `assistant_message_finalized` | session_id, message_id | AI message complete |

## Database Schema (SQLite)

```sql
-- Sessions
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  workspace TEXT,
  mode TEXT NOT NULL DEFAULT 'build',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Messages
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  tool_calls TEXT,  -- JSON
  segments TEXT,     -- JSON
  thinking_content TEXT,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

-- Tool calls
CREATE TABLE tool_calls (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES messages(id),
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  target TEXT,
  diff TEXT,        -- JSON
  output TEXT,
  duration INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
);

-- Plans
CREATE TABLE plans (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  title TEXT,
  markdown TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

-- Settings
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

## Multi-Provider LLM Support

```typescript
interface Provider {
  id: string;
  name: string;
  baseUrl: string;       // API endpoint
  apiKey: string;        // Stored locally, encrypted
  model: string;         // e.g., "gpt-4o"
  isEnabled: boolean;
  isActive: boolean;     // Only one active at a time
  supportedProviderId?: string;
}
```

Supported providers:
- **OpenAI**: gpt-4o, gpt-4o-mini, o1, o1-mini, o3-mini
- **Anthropic**: claude-sonnet-4, claude-haiku-4, claude-opus-4
- **Google**: gemini-2.5-pro, gemini-2.5-flash, gemini-2.0-flash
- **Custom**: Any OpenAI-compatible endpoint

## Tool Approval System

```
Tool Call Created
       ↓
Is it whitelisted? ─── Yes ──→ Auto-approve → Execute
       ↓ No
Is autoRunEnabled? ─── Yes ──→ Check allowlist → Match? → Execute
       ↓ No                                    ↓ No
Show ConfirmationModal
       ↓
User decides:
├── Accept → Execute (add to allowlist if "don't ask again")
└── Reject → Mark as denied, inform agent
```

## Change Tracking

Every file modification is tracked in the ChangelogPanel:

```typescript
interface ChangelogEntry {
  id: string;
  filePath: string;
  added: number;        // Lines added
  removed: number;      // Lines removed
  status: 'added' | 'modified' | 'deleted';
  diff: FileDiff;       // Full diff lines
  accepted?: boolean | null;  // null = pending
}
```

Users can accept/reject individual file changes. Rejected changes are reverted.
