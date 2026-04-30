# Coding Guidelines — AgoraAI

## TypeScript / React Rules

### General
- **Strict mode**: Always enable `strict: true` in tsconfig.json.
- **No `any`**: Use `unknown` and type guards instead. If unavoidable, add a `// eslint-disable-next-line` comment with explanation.
- **Explicit return types**: Add return types to exported functions and React components.
- **Prefer `interface` over `type`** for object shapes; use `type` for unions, intersections, and utility types.
- **Use `as const`** for literal objects and arrays that should be inferred narrowly.

### Components
- Functional components only — no class components.
- One component per file. Small helper/sub-components may be co-located in the same file.
- Component file names: PascalCase (e.g., `ChatTimeline.tsx`).
- Props interface named `{ComponentName}Props`, exported alongside the component.
- Use `React.FC` sparingly; prefer explicit props destructuring:

```tsx
// ✅ Preferred
export function ChatTimeline({ messages, isStreaming }: ChatTimelineProps) {
  // ...
}

// ❌ Avoid
const ChatTimeline: React.FC<ChatTimelineProps> = ({ messages, isStreaming }) => {
  // ...
};
```

### State Management
- **Zustand stores** for all global state. Separate `State` and `Actions` interfaces.
- **React Query** for async/server state (data fetching, caching).
- **`useState`** for component-local state only.
- **No prop drilling** — use stores or context for deeply shared state.
- Store file names: kebab-case (e.g., `chat-store.ts`).

### Styling
- **TailwindCSS v4** utility classes only — no inline styles except for dynamic values.
- Use `cn()` from `@/lib/utils` for conditional class merging.
- Theme colors via CSS custom properties (`var(--bg)`, `var(--fg)`, etc.).
- Dark mode via `dark` class on `<html>`; theme via `theme-{id}` class.

### Animations
- **Framer Motion** for all animations.
- Define shared animation variants in `@/lib/motion.ts`.
- Use `AnimatePresence` for enter/exit transitions.
- Keep animations subtle and performant — prefer `opacity` and `transform`.

## Rust Rules

### General
- **`thiserror`** for library error types; **`anyhow`** for application-level errors.
- **No `unwrap()`** in production code — use `?`, `ok_or`, or explicit error handling.
- **Clippy**: All code must pass `cargo clippy` with no warnings.
- **Formatting**: Use `cargo fmt`. No exceptions.

### Tauri Commands
- All commands must return `Result<T, String>` or a serializable error type.
- Use `#[tauri::command]` macro.
- Validate all inputs before processing.
- Use `tauri::Emitter` for streaming events, never blocking the main thread.

### Async
- Use `tokio` runtime for all async operations.
- Prefer `tokio::spawn` for long-running tasks.
- Use channels (`tokio::sync::mpsc`) for inter-task communication.

### Database
- Use `rusqlite` with prepared statements (no string interpolation in SQL).
- Wrap DB operations in a `Db` struct with methods.
- Use transactions for multi-step operations.

## CSS Rules

### TailwindCSS
- Use utility classes only — never write raw CSS except in `globals.css`.
- Use the `@apply` directive sparingly and only in `globals.css`.
- Responsive: use `sm:`, `md:`, `lg:` prefixes. Mobile-first approach.
- Use `cn()` for conditional class merging, never string concatenation.

### Theme Variables
- All color tokens defined as CSS custom properties in `globals.css`.
- Theme switching via class on `<html>` element.
- Never hardcode hex colors in component files — use `var(--token)` or Tailwind theme tokens.

## File Naming Conventions

| Type | Convention | Example |
|------|-----------|---------|
| React component | PascalCase.tsx | `ChatTimeline.tsx` |
| Store | kebab-case.ts | `chat-store.ts` |
| Service | kebab-case.ts | `agent-service.ts` |
| Hook | camelCase.ts | `useKeyboardShortcuts.ts` |
| Type file | kebab-case.ts | `chat.ts` |
| Utility | kebab-case.ts | `utils.ts` |
| Barrel export | index.ts | `components/shared/index.ts` |
| CSS | kebab-case.css | `globals.css` |
| Test | *.test.tsx | `ChatTimeline.test.tsx` |

## Import Order

Organize imports in this order, separated by blank lines:

```typescript
// 1. React and framework
import React, { useState, useCallback } from 'react';

// 2. External libraries
import { motion, AnimatePresence } from 'framer-motion';
import { create } from 'zustand';

// 3. Internal components (UI primitives first, then features)
import { Button } from '@/components/ui/button';
import { ChatTimeline } from '@/components/chat/ChatTimeline';

// 4. Stores
import { useChatStore } from '@/stores/chat-store';

// 5. Services
import { getAgentService } from '@/services/agent-service';

// 6. Hooks
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts';

// 7. Types
import type { ChatMessage, Mode } from '@/types';

// 8. Utilities
import { cn, formatDuration } from '@/lib/utils';
```

## Error Handling

### Frontend
- Use `try/catch` around all async operations and Tauri invocations.
- Display errors to the user via the toast system (`sonner`).
- Never swallow errors silently — at minimum, log to console.
- Use the `Result<T, E>` type from `@/types/common` for service return values.

### Backend (Rust)
- All Tauri commands return `Result<T, String>`.
- Use `anyhow::Context` for error context.
- Log errors with the `log` crate.
- Never panic in production code.

## Testing

### Unit Tests
- Use `vitest` for frontend tests.
- Test stores independently with `vi.mock`.
- Test components with React Testing Library patterns.
- Aim for meaningful coverage, not 100%.

### Integration Tests
- Test service layer with mock Tauri IPC.
- Test store-service interactions.

### E2E Tests
- Use Tauri's WebDriver support for full E2E.
- Test critical paths: send message, approve tool, change settings.
