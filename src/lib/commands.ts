import { open } from "@tauri-apps/plugin-dialog";
import {
  MessageSquare,
  Files,
  GitBranch,
  AlertOctagon,
  Plus,
  Hammer,
  Eye,
  FolderOpen,
  PanelLeftClose,
  RefreshCw,
  type LucideIcon,
  MessageCircle,
  CornerDownLeft,
  Settings,
  Palette,
  Database,
  Sparkles,
  Search,
} from "lucide-react";
import { useAppStore } from "../stores/appStore";

export interface Command {
  id: string;
  title: string;
  hint?: string;
  group:
    | "Navigation"
    | "Session"
    | "Workspace"
    | "Agent"
    | "Diagnostics"
    | "Index"
    | "Preferences";
  /** Human-readable shortcut displayed in UI. */
  shortcut?: string;
  /** Programmatic shortcut matcher — consumed by the global key handler. */
  keybinding?: Keybinding;
  icon: LucideIcon;
  /** Return false to indicate the command was a no-op (e.g. preconditions). */
  run: () => void | Promise<void>;
  /** Whether the command should currently appear in the palette. */
  when?: () => boolean;
}

export interface Keybinding {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
}

const isMac = typeof navigator !== "undefined" && /Mac/i.test(navigator.userAgent);
export const META_LABEL = isMac ? "⌘" : "Ctrl";

/**
 * Build the list of commands. Called by both the palette UI and the shortcut
 * dispatcher so they stay in lockstep.
 */
export function getCommands(): Command[] {
  const s = useAppStore.getState();

  const openWorkspace = async () => {
    try {
      const folder = (await open({
        directory: true,
        multiple: false,
        title: "Open workspace folder",
      })) as string | null;
      if (folder) await s.selectWorkspace(folder);
    } catch (e) {
      console.error("openWorkspace failed:", e);
    }
  };

  return [
    // Navigation
    {
      id: "view.chats",
      title: "View: Chats",
      group: "Navigation",
      icon: MessageSquare,
      shortcut: `${META_LABEL}+1`,
      keybinding: { key: "1", ctrl: true },
      run: () => s.setSidebarView("chats"),
    },
    {
      id: "view.files",
      title: "View: Explorer",
      group: "Navigation",
      icon: Files,
      shortcut: `${META_LABEL}+2`,
      keybinding: { key: "2", ctrl: true },
      run: () => s.setSidebarView("files"),
    },
    {
      id: "view.changes",
      title: "View: Changes",
      group: "Navigation",
      icon: GitBranch,
      shortcut: `${META_LABEL}+3`,
      keybinding: { key: "3", ctrl: true },
      run: () => s.setSidebarView("changes"),
    },
    {
      id: "view.problems",
      title: "View: Problems",
      group: "Navigation",
      icon: AlertOctagon,
      shortcut: `${META_LABEL}+4`,
      keybinding: { key: "4", ctrl: true },
      run: () => s.setSidebarView("problems"),
    },
    {
      id: "view.toggle-sidebar",
      title: "View: Toggle Side Panel",
      group: "Navigation",
      icon: PanelLeftClose,
      shortcut: `${META_LABEL}+B`,
      keybinding: { key: "b", ctrl: true },
      run: () => s.toggleSidebar(),
    },
    {
      id: "view.focus-composer",
      title: "Focus chat composer",
      group: "Navigation",
      icon: CornerDownLeft,
      shortcut: `${META_LABEL}+/`,
      keybinding: { key: "/", ctrl: true },
      run: () => s.requestFocusInput(),
    },

    // Session
    {
      id: "session.new",
      title: "New chat",
      group: "Session",
      icon: Plus,
      shortcut: `${META_LABEL}+N`,
      keybinding: { key: "n", ctrl: true },
      when: () => !!s.workspace,
      run: () => {
        s.newSession({ mode: s.mode }).catch(() => {});
      },
    },

    // Agent / mode
    {
      id: "mode.plan",
      title: "Switch to Plan mode",
      hint: "Read-only exploration",
      group: "Agent",
      icon: Eye,
      run: () => s.setMode("plan"),
    },
    {
      id: "mode.build",
      title: "Switch to Build mode",
      hint: "Can edit and run commands",
      group: "Agent",
      icon: Hammer,
      run: () => s.setMode("build"),
    },
    {
      id: "mode.toggle",
      title: "Toggle Plan / Build mode",
      group: "Agent",
      icon: Hammer,
      shortcut: `${META_LABEL}+Shift+M`,
      keybinding: { key: "m", ctrl: true, shift: true },
      run: () => s.toggleMode(),
    },

    // Workspace
    {
      id: "workspace.open",
      title: "Open folder…",
      group: "Workspace",
      icon: FolderOpen,
      shortcut: `${META_LABEL}+Shift+O`,
      keybinding: { key: "o", ctrl: true, shift: true },
      run: openWorkspace,
    },

    // Diagnostics
    {
      id: "diagnostics.run",
      title: "Run diagnostics (cargo check / tsc)",
      group: "Diagnostics",
      icon: RefreshCw,
      shortcut: `${META_LABEL}+Shift+D`,
      keybinding: { key: "d", ctrl: true, shift: true },
      when: () => !!s.workspace,
      run: () => {
        s.setSidebarView("problems");
        s.runDiagnostics().catch(() => {});
      },
    },

    // Workspace index
    {
      id: "index.rebuild",
      title: "Rebuild workspace index",
      hint: "Keyword (BM25) search — fast, no API usage",
      group: "Index",
      icon: Database,
      when: () => !!s.workspace && !s.isIndexing,
      run: () => {
        s.reindexWorkspace().catch(() => {});
      },
    },
    {
      id: "index.semantic",
      title: "Build semantic index",
      hint: "Enables natural-language search — uses OpenAI embeddings",
      group: "Index",
      icon: Sparkles,
      when: () => !!s.workspace && !!s.apiKey && !s.isEmbedding,
      run: () => {
        s.buildSemanticIndex().catch(() => {});
      },
    },
    {
      id: "index.search",
      title: "Search workspace…",
      hint: "Open code search across the indexed workspace",
      group: "Index",
      icon: Search,
      shortcut: `${META_LABEL}+Shift+F`,
      keybinding: { key: "f", ctrl: true, shift: true },
      when: () => !!s.workspace,
      run: () => s.openCodeSearch(),
    },

    // Command palette self-reference (not bound; palette handles its own)
    {
      id: "palette.open",
      title: "Open Command Palette",
      group: "Navigation",
      icon: MessageCircle,
      shortcut: `${META_LABEL}+K`,
      run: () => s.openCommandPalette(),
    },

    // Preferences
    {
      id: "settings.open",
      title: "Open Settings",
      group: "Preferences",
      icon: Settings,
      shortcut: `${META_LABEL}+,`,
      keybinding: { key: ",", ctrl: true },
      run: () => s.openSettings(),
    },
    {
      id: "theme.dark",
      title: "Theme: Default (dark)",
      group: "Preferences",
      icon: Palette,
      run: () => s.setTheme("dark"),
    },
    {
      id: "theme.midnight",
      title: "Theme: Midnight",
      group: "Preferences",
      icon: Palette,
      run: () => s.setTheme("midnight"),
    },
    {
      id: "theme.dim",
      title: "Theme: Dim",
      group: "Preferences",
      icon: Palette,
      run: () => s.setTheme("dim"),
    },
  ];
}

/** True when the event matches the binding. */
export function matches(e: KeyboardEvent, b: Keybinding): boolean {
  if (b.key.toLowerCase() !== e.key.toLowerCase()) return false;
  const wantCtrl = !!b.ctrl;
  const wantShift = !!b.shift;
  const wantAlt = !!b.alt;
  // On macOS, accept either Meta (Cmd) or Ctrl to cover both worlds.
  const ctrlPressed = e.ctrlKey || e.metaKey;
  if (wantCtrl !== ctrlPressed) return false;
  if (wantShift !== e.shiftKey) return false;
  if (wantAlt !== e.altKey) return false;
  return true;
}
