/**
 * Central source of truth for keyboard shortcuts.
 * Used by the command menu, the Keyboard section of Settings, and the
 * Shortcuts overlay (Ctrl+/).
 *
 * Keys are written in a portable notation:
 *   Mod  -> Cmd on macOS, Ctrl elsewhere
 *   Alt  -> Option on macOS
 *   Shift
 *   Enter, Esc, Tab, /, 1..9
 */

export interface Shortcut {
  id: string;
  label: string;
  keys: string[];
  description?: string;
}

export interface ShortcutGroup {
  id: string;
  label: string;
  shortcuts: Shortcut[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    id: 'global',
    label: 'Global',
    shortcuts: [
      { id: 'open-command-menu', label: 'Open Command Menu', keys: ['Mod', 'K'] },
      { id: 'open-settings',     label: 'Open Settings',     keys: ['Mod', ','] },
      { id: 'open-shortcuts',    label: 'Show keyboard shortcuts', keys: ['Mod', '/'] },
      { id: 'new-session',       label: 'New Session',       keys: ['Mod', 'N'] },
      { id: 'new-project',       label: 'New Project',       keys: ['Mod', 'Shift', 'N'] },
      { id: 'toggle-sidebar',    label: 'Toggle Sidebar',    keys: ['Mod', 'B'] },
      { id: 'toggle-changelog',  label: 'Toggle Changelog panel', keys: ['Mod', 'Shift', 'C'] },
    ],
  },
  {
    id: 'composer',
    label: 'Prompt Composer',
    shortcuts: [
      { id: 'send',         label: 'Send message',           keys: ['Enter'] },
      { id: 'newline',      label: 'Insert new line',        keys: ['Shift', 'Enter'] },
      { id: 'stop',         label: 'Stop generation',        keys: ['Esc'] },
      { id: 'toggle-mode',  label: 'Toggle Plan / Build mode (when empty)', keys: ['Tab'] },
      { id: 'mention-file', label: 'Mention a file',         keys: ['@'] },
      { id: 'command',      label: 'Insert command',         keys: ['/'] },
      { id: 'upload-image', label: 'Upload image',           keys: ['Mod', 'I'] },
      { id: 'paste-image',  label: 'Paste image from clipboard', keys: ['Mod', 'V'] },
    ],
  },
  {
    id: 'chat',
    label: 'Chat',
    shortcuts: [
      { id: 'focus-composer', label: 'Focus composer', keys: ['Mod', 'L'] },
      { id: 'scroll-bottom',  label: 'Scroll to latest', keys: ['Mod', 'End'] },
    ],
  },
  {
    id: 'plan',
    label: 'Plan Viewer',
    shortcuts: [
      { id: 'add-comment',  label: 'Comment on selection', keys: ['Mod', 'Shift', 'M'] },
      { id: 'resolve',      label: 'Resolve current comment', keys: ['Mod', 'Enter'] },
    ],
  },
  {
    id: 'approval',
    label: 'Command Approval',
    shortcuts: [
      { id: 'allow-once',   label: 'Allow this command once', keys: ['A'] },
      { id: 'always-allow', label: 'Always allow in workspace', keys: ['Shift', 'A'] },
      { id: 'deny',         label: 'Deny',                   keys: ['D'] },
    ],
  },
];

/**
 * Render a key token for display, localizing Mod/Alt to the platform.
 */
export function keyLabel(key: string, isMac: boolean = detectIsMac()): string {
  switch (key) {
    case 'Mod':
      return isMac ? '⌘' : 'Ctrl';
    case 'Alt':
      return isMac ? '⌥' : 'Alt';
    case 'Shift':
      return isMac ? '⇧' : 'Shift';
    case 'Enter':
      return isMac ? '↵' : 'Enter';
    case 'Esc':
      return 'Esc';
    default:
      return key;
  }
}

function detectIsMac(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac|iPod|iPhone|iPad/.test(navigator.platform);
}

export function getAllShortcuts(): Shortcut[] {
  return SHORTCUT_GROUPS.flatMap((g) => g.shortcuts);
}

export function searchShortcuts(query: string): { group: ShortcutGroup; matches: Shortcut[] }[] {
  const q = query.trim().toLowerCase();
  if (!q) return SHORTCUT_GROUPS.map((g) => ({ group: g, matches: g.shortcuts }));
  return SHORTCUT_GROUPS
    .map((g) => ({
      group: g,
      matches: g.shortcuts.filter(
        (s) =>
          s.label.toLowerCase().includes(q) ||
          s.keys.join(' ').toLowerCase().includes(q) ||
          (s.description && s.description.toLowerCase().includes(q))
      ),
    }))
    .filter((r) => r.matches.length > 0);
}
