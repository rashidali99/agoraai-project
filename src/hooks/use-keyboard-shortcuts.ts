/**
 * Keyboard shortcuts hook — registers and manages 20 shortcuts in 5 groups.
 */

import { useEffect, useCallback } from 'react';
import { SHORTCUT_GROUPS, type Shortcut, type ShortcutGroup } from '@/lib/shortcuts';
import { useUIStore } from '@/stores/ui-store';
import { useSessionStore } from '@/stores/session-store';
import { useChatStore } from '@/stores/chat-store';

export interface RegisteredShortcut {
  id: string;
  label: string;
  keys: string[];
  group: string;
  handler: () => void;
}

/**
 * Resolves a key combination like ['Mod', 'K'] into a normalized string
 * for comparison with KeyboardEvent.
 */
function matchesShortcut(
  event: KeyboardEvent,
  keys: string[]
): boolean {
  const isMac = /Mac|iPod|iPhone|iPad/.test(navigator.platform);

  const required: Record<string, boolean> = {};
  for (const key of keys) {
    if (key === 'Mod') required[isMac ? 'meta' : 'ctrl'] = true;
    else if (key === 'Alt') required[isMac ? 'alt' : 'alt'] = true;
    else if (key === 'Shift') required.shift = true;
    else required.key = true;
  }

  const ctrlMatch = required.ctrl ? event.ctrlKey : !event.ctrlKey;
  const metaMatch = required.meta ? event.metaKey : !event.metaKey;
  const altMatch = required.alt ? event.altKey : !event.altKey;
  const shiftMatch = required.shift ? event.shiftKey : !event.shiftKey;

  let keyMatch = true;
  const mainKey = keys.find((k) => !['Mod', 'Alt', 'Shift'].includes(k));
  if (mainKey) {
    keyMatch = event.key.toLowerCase() === mainKey.toLowerCase()
      || event.code === mainKey;
  }

  return ctrlMatch && metaMatch && altMatch && shiftMatch && keyMatch;
}

export function useKeyboardShortcuts(): RegisteredShortcut[] {
  const ui = useUIStore();
  const session = useSessionStore();
  const chat = useChatStore();

  const handlers: Record<string, () => void> = {
    // Global
    'open-command-menu': () => ui.openCommandPalette(),
    'open-settings': () => ui.openSettings(),
    'open-shortcuts': () => ui.toggleShortcuts(),
    'new-session': () => session.createSession(),
    'new-project': () => {}, // handled at app level
    'toggle-sidebar': () => ui.toggleSidebar(),
    'toggle-changelog': () => ui.toggleChangelog(),

    // Composer (handled in PromptComposer component — stubs here)
    'send': () => {},
    'newline': () => {},
    'stop': () => chat.stopStreaming(),
    'toggle-mode': () => {},
    'mention-file': () => {},
    'command': () => {},
    'upload-image': () => {},
    'paste-image': () => {},

    // Chat
    'focus-composer': () => {},
    'scroll-bottom': () => {},

    // Plan Viewer
    'add-comment': () => {},
    'resolve': () => {},

    // Approval
    'allow-once': () => {},
    'always-allow': () => {},
    'deny': () => {},
  };

  const registered: RegisteredShortcut[] = SHORTCUT_GROUPS.flatMap((group) =>
    group.shortcuts.map((s) => ({
      id: s.id,
      label: s.label,
      keys: s.keys,
      group: group.label,
      handler: handlers[s.id] || (() => {}),
    }))
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      // Skip if user is typing in an input/textarea
      const target = event.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

      for (const shortcut of registered) {
        if (matchesShortcut(event, shortcut.keys)) {
          // Allow some shortcuts even in input fields
          const allowedInInput = ['open-command-menu', 'open-settings', 'open-shortcuts', 'toggle-sidebar', 'stop'];
          if (isInput && !allowedInInput.includes(shortcut.id)) continue;

          event.preventDefault();
          shortcut.handler();
          return;
        }
      }
    },
    [registered]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return registered;
}
