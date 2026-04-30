import { useEffect } from "react";
import { useAppStore } from "../stores/appStore";
import { getCommands, matches } from "./commands";

/**
 * Registers a single keydown listener on `window` and dispatches to registered
 * commands whose keybinding matches.
 *
 * Rules:
 * - Ctrl/Cmd + K always opens the palette.
 * - When the palette is open, shortcut dispatch is paused (the palette owns
 *   keyboard focus and has its own handlers).
 * - Shortcuts are allowed while inputs/textareas are focused EXCEPT for the
 *   focus-composer shortcut (Ctrl+/) which is always allowed, and navigation
 *   shortcuts like Ctrl+1..4 which are also always allowed.
 */
export function useGlobalShortcuts() {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;

      // Don't dispatch any app shortcuts while the onboarding wizard is up —
      // it covers the whole screen and the palette/search overlays would be
      // rendered underneath it, making shortcuts look like they're broken.
      // The wizard has its own Escape handler to get out.
      if (useAppStore.getState().onboardingOpen) return;

      // Ctrl/Cmd + K — open palette (also Ctrl+Shift+P for VS Code parity).
      const isCtrl = e.ctrlKey || e.metaKey;
      if (
        isCtrl &&
        !e.altKey &&
        ((e.key.toLowerCase() === "k" && !e.shiftKey) ||
          (e.key.toLowerCase() === "p" && e.shiftKey))
      ) {
        e.preventDefault();
        const { commandPaletteOpen, openCommandPalette, closeCommandPalette } =
          useAppStore.getState();
        if (commandPaletteOpen) closeCommandPalette();
        else openCommandPalette();
        return;
      }

      // Skip while palette or code search is open — they own their own keys.
      const st = useAppStore.getState();
      if (st.commandPaletteOpen || st.codeSearchOpen) return;

      const cmds = getCommands();
      for (const c of cmds) {
        if (!c.keybinding) continue;
        if (!matches(e, c.keybinding)) continue;

        // Respect "when" conditions.
        if (c.when && !c.when()) continue;

        // Allow focus-composer, toggle-sidebar, and number-view shortcuts even
        // when typing; block everything else inside editable targets.
        const target = e.target as HTMLElement | null;
        const inEditable =
          !!target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable);
        const alwaysAllowed = new Set([
          "view.chats",
          "view.files",
          "view.changes",
          "view.problems",
          "view.toggle-sidebar",
          "view.focus-composer",
          "palette.open",
          "mode.toggle",
        ]);
        if (inEditable && !alwaysAllowed.has(c.id)) continue;

        e.preventDefault();
        void c.run();
        return;
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
}
